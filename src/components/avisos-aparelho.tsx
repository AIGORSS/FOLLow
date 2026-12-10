"use client";
import { useEffect, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { base64UrlParaBytes, situacaoAparelho, type SituacaoAparelho } from "@/lib/push-comum";
import { enviarAvisoTeste } from "@/app/push-actions";

type Estado = "verificando" | SituacaoAparelho | "ativo";

function instalado() {
  return window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function lerSituacao(): SituacaoAparelho {
  return situacaoAparelho({
    agente: navigator.userAgent,
    instalado: instalado(),
    temServiceWorker: "serviceWorker" in navigator,
    temPush: "PushManager" in window,
    temNotificacao: "Notification" in window,
    permissao: "Notification" in window ? Notification.permission : null,
  });
}

async function registroSW() {
  const atual = await navigator.serviceWorker.getRegistration("/");
  if (atual) return atual;
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  return navigator.serviceWorker.ready;
}

/** Guarda (ou atualiza) este aparelho para o usuário logado. */
async function salvar(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await createClient().rpc("registrar_push", {
    p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh ?? "", p_auth: j.keys?.auth ?? "", p_agente: navigator.userAgent.slice(0, 300),
  });
  if (error) throw new Error(error.message);
}

/**
 * Liga e desliga as notificações neste aparelho (celular, computador ou app instalado).
 * `chavePublica` nula = o servidor ainda não tem as chaves de envio configuradas.
 */
export function AvisosAparelho({ chavePublica, compacto = false }: { chavePublica: string | null; compacto?: boolean }) {
  const [estado, setEstado] = useState<Estado>("verificando");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    let vivo = true;
    (async () => {
      const s = lerSituacao();
      if (s !== "pronto" || !chavePublica) { if (vivo) setEstado(s); return; }
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        if (sub && Notification.permission === "granted") {
          await salvar(sub); // mantém o aparelho ligado à conta que está usando agora
          if (vivo) setEstado("ativo");
          return;
        }
      } catch { /* segue como "pronto" */ }
      if (vivo) setEstado("pronto");
    })();
    return () => { vivo = false; };
  }, [chavePublica]);

  if (!chavePublica || estado === "verificando") return null;

  function ativar() {
    setMsg(null);
    iniciar(async () => {
      try {
        const permissao = await Notification.requestPermission();
        if (permissao !== "granted") {
          setEstado(permissao === "denied" ? "bloqueado" : "pronto");
          return;
        }
        const reg = await registroSW();
        const sub = (await reg.pushManager.getSubscription())
          ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlParaBytes(chavePublica!) });
        await salvar(sub);
        setEstado("ativo");
        setMsg({ tipo: "ok", texto: "Pronto! Os avisos chegam neste aparelho mesmo com o app fechado." });
      } catch (e) {
        setMsg({ tipo: "erro", texto: `Não foi possível ativar: ${(e as Error).message}` });
      }
    });
  }

  function desativar() {
    setMsg(null);
    iniciar(async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          await createClient().rpc("remover_push", { p_endpoint: sub.endpoint });
          await sub.unsubscribe();
        }
        setEstado("pronto");
      } catch (e) {
        setMsg({ tipo: "erro", texto: `Não foi possível desativar: ${(e as Error).message}` });
      }
    });
  }

  function testar() {
    setMsg(null);
    iniciar(async () => {
      const r = await enviarAvisoTeste();
      setMsg(r.erro ? { tipo: "erro", texto: r.erro } : { tipo: "ok", texto: "Aviso de teste enviado. Deve aparecer em instantes." });
    });
  }

  const caixa = compacto ? "border-t border-slate-100 px-4 py-3" : "rounded-2xl border border-slate-200 bg-white p-4";
  const botao = "min-h-10 rounded-lg px-3 text-sm font-semibold disabled:opacity-60";

  return (
    <div className={caixa}>
      <p className="text-sm font-semibold">Avisos neste aparelho</p>
      {estado === "iphone-instalar" && (
        <p className="mt-1 text-sm text-slate-600">
          No iPhone, os avisos funcionam no app instalado: toque em <strong>Compartilhar</strong> e depois em{" "}
          <strong>Adicionar à Tela de Início</strong>. Abra o AutoSyn pelo ícone e ative aqui.
        </p>
      )}
      {estado === "sem-suporte" && (
        <p className="mt-1 text-sm text-slate-600">Este navegador não recebe notificações. Use o Chrome, Edge, Firefox ou Safari atualizado.</p>
      )}
      {estado === "bloqueado" && (
        <p className="mt-1 text-sm text-slate-600">
          As notificações estão bloqueadas para o AutoSyn. Libere nas configurações do navegador (ícone de cadeado ao lado do endereço)
          ou do celular e volte aqui.
        </p>
      )}
      {estado === "pronto" && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">Receba respostas de clientes, pedidos de horário e recados da equipe mesmo com o app fechado.</p>
          <button type="button" onClick={ativar} disabled={pendente} className={`${botao} bg-marca-600 text-white hover:bg-marca-700`}>
            {pendente ? "Ativando…" : "Ativar avisos"}
          </button>
        </div>
      )}
      {estado === "ativo" && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-emerald-700">Ativado neste aparelho ✓</p>
          <span className="flex gap-2">
            <button type="button" onClick={testar} disabled={pendente} className={`${botao} border border-slate-300 hover:bg-slate-50`}>Testar</button>
            <button type="button" onClick={desativar} disabled={pendente} className={`${botao} text-slate-600 hover:bg-slate-100`}>Desativar</button>
          </span>
        </div>
      )}
      {msg && <p role="status" className={`mt-2 text-sm ${msg.tipo === "ok" ? "text-emerald-700" : "text-red-700"}`}>{msg.texto}</p>}
    </div>
  );
}
