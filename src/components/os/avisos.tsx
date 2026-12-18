"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NOMES_STATUS } from "@/lib/tipos";
import { dataHora } from "@/lib/os";
import type { Aviso } from "@/lib/notificacoes-dados";
import { Alerta } from "@/components/ui";
import { marcarAviso } from "@/app/(app)/atendimentos/os-actions";
import { MaisAcoes } from "@/components/mais-acoes";

const ICONE_WHATS = (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2z" />
  </svg>
);

/** Um aviso de WhatsApp pendente: mensagem pronta, enviar com 1 clique ou descartar. */
export function AvisoPendente({ aviso, mostrarAtendimento = false, compacto = false }: { aviso: Aviso; mostrarAtendimento?: boolean; compacto?: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [verTexto, setVerTexto] = useState(false);

  function marcar(situacao: "enviada" | "descartada") {
    setErro(null);
    iniciar(async () => {
      const r = await marcarAviso(aviso.id, situacao);
      if (r.erro) setErro(r.erro);
      router.refresh();
    });
  }

  if (compacto) {
    const primeiroNome = aviso.cliente.split(" ")[0];
    return (
      <li className="py-1">
        <div className="flex items-center gap-2">
          <Link href={`/atendimentos/${aviso.atendimentoId}`} className="-ml-2 min-w-0 flex-1 rounded-lg px-2 py-1.5 hover:bg-slate-50">
            <span className="block truncate text-sm font-medium">{aviso.placa} · {NOMES_STATUS[aviso.status]}</span>
            <span className="block truncate text-xs text-slate-500">avisar {primeiroNome} · nº {aviso.numero}</span>
          </Link>
          {aviso.whatsapp ? (
            <a
              href={aviso.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={pendente}
              aria-label={`Enviar aviso para ${primeiroNome} pelo WhatsApp`}
              title="Enviar pelo WhatsApp"
              onClick={() => marcar("enviada")}
              className="botao-3d botao-3d-claro inline-flex h-10 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 text-sm font-medium text-green-800 hover:bg-green-100"
            >
              {ICONE_WHATS}<span className="hidden min-[400px]:inline">Enviar</span>
            </a>
          ) : (
            <span className="shrink-0 text-xs text-slate-500">sem WhatsApp</span>
          )}
          <MaisAcoes rotulo={`Mais ações do aviso para ${primeiroNome}`}>
            <button type="button" className="flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm hover:bg-slate-100" onClick={() => setVerTexto((v) => !v)}>
              {verTexto ? "Ocultar mensagem" : "Ver mensagem"}
            </button>
            <button type="button" disabled={pendente} className="flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm hover:bg-slate-100" onClick={() => marcar("descartada")}>
              Não avisar
            </button>
          </MaisAcoes>
        </div>
        {verTexto && <p className="mt-1 whitespace-pre-line rounded bg-slate-50 p-2 text-sm text-slate-700">{aviso.mensagem}</p>}
        {erro && <div className="mt-1"><Alerta>{erro}</Alerta></div>}
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          {mostrarAtendimento && (
            <Link href={`/atendimentos/${aviso.atendimentoId}`} className="font-semibold hover:underline">
              {aviso.placa} · nº {aviso.numero} ·{" "}
            </Link>
          )}
          <span className="font-medium">{NOMES_STATUS[aviso.status]}</span>
          <span className="text-slate-600"> · avisar {aviso.cliente.split(" ")[0]}</span>
        </p>
        <button type="button" className="text-xs font-medium text-slate-600 underline" onClick={() => setVerTexto((v) => !v)}>
          {verTexto ? "Ocultar mensagem" : "Ver mensagem"}
        </button>
      </div>
      {verTexto && <p className="whitespace-pre-line rounded bg-slate-50 p-2 text-sm text-slate-700">{aviso.mensagem}</p>}
      {erro && <Alerta>{erro}</Alerta>}
      <div className="flex flex-wrap gap-2">
        {aviso.whatsapp ? (
          <a
            href={aviso.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={pendente}
            onClick={() => marcar("enviada")}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-green-700 px-3 text-sm font-semibold text-white hover:bg-green-800"
          >
            {ICONE_WHATS}
            Enviar pelo WhatsApp
          </a>
        ) : (
          <span className="text-sm text-slate-600">Cliente sem WhatsApp válido.</span>
        )}
        <button
          type="button"
          disabled={pendente}
          onClick={() => marcar("descartada")}
          className="min-h-10 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          Não avisar
        </button>
      </div>
    </div>
  );
}

const SITUACAO: Record<Aviso["situacao"], string> = {
  pendente: "pendente",
  enviada: "enviado",
  falhou: "falhou",
  descartada: "descartado",
};

/** Histórico de avisos enviados (WhatsApp e e-mail) de um atendimento. */
export function HistoricoAvisos({ avisos }: { avisos: Aviso[] }) {
  const lista = avisos.filter((a) => !(a.canal === "whatsapp" && a.situacao === "pendente"));
  if (!lista.length) return null;
  return (
    <ul className="mt-2 flex flex-col gap-1 text-xs text-slate-600">
      {lista.map((a) => (
        <li key={a.id}>
          {a.canal === "email" ? "E-mail" : "WhatsApp"} · {NOMES_STATUS[a.status]} ·{" "}
          <span className={a.situacao === "falhou" ? "font-semibold text-red-700" : a.situacao === "enviada" ? "text-green-700" : ""}>
            {SITUACAO[a.situacao]}
          </span>
          {a.enviadaEm ? ` em ${dataHora(a.enviadaEm)}` : a.situacao === "pendente" ? ` desde ${dataHora(a.criadoEm)}` : ""}
          {a.erro && <span className="text-red-700"> ({a.erro})</span>}
        </li>
      ))}
    </ul>
  );
}
