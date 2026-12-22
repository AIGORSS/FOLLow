"use client";
import { useState } from "react";
import { desativar as desativarFator, iniciarCadastro, verificarCodigo } from "./mfa-actions";
import { Alerta, Botao, Campo } from "@/components/ui";

type Cadastro = { id: string; qr: string; segredo: string };

/** Ativar (QR Code + código) e desativar a verificação em duas etapas (TOTP do Supabase Auth). */
export function DuasEtapas({ fatorId, destino }: { fatorId: string | null; destino: string }) {
  const [cadastro, setCadastro] = useState<Cadastro | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function comecar() {
    setOcupado(true);
    setErro("");
    const r = await iniciarCadastro();
    setOcupado(false);
    if (r.erro || !r.id || !r.qr || !r.segredo) return setErro(r.erro ?? "Não foi possível começar agora. Tente de novo em instantes.");
    setCadastro({ id: r.id, qr: r.qr, segredo: r.segredo });
  }

  async function confirmar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cadastro) return;
    const codigo = String(new FormData(e.currentTarget).get("codigo") ?? "").replace(/\D/g, "");
    if (codigo.length !== 6) return setErro("Digite os 6 números que aparecem no aplicativo.");
    setOcupado(true);
    setErro("");
    const r = await verificarCodigo(cadastro.id, codigo);
    if (r.erro) {
      setOcupado(false);
      return setErro(r.erro);
    }
    window.location.assign(destino);
  }

  async function desativar() {
    if (!fatorId || !confirm("Desativar a verificação em duas etapas? Sua conta fica protegida só pela senha.")) return;
    setOcupado(true);
    const r = await desativarFator(fatorId);
    if (r.erro) {
      setOcupado(false);
      return setErro(r.erro);
    }
    window.location.reload();
  }

  if (fatorId) {
    return (
      <div className="flex flex-col gap-3">
        {erro && <Alerta>{erro}</Alerta>}
        <Alerta tipo="sucesso">Ativada. O login pede o código do aplicativo autenticador.</Alerta>
        <div><Botao variante="perigo" onClick={desativar} disabled={ocupado}>Desativar</Botao></div>
      </div>
    );
  }

  if (!cadastro) {
    return (
      <div className="flex flex-col gap-3">
        {erro && <Alerta>{erro}</Alerta>}
        <p className="text-sm text-slate-600">
          Você vai precisar de um aplicativo autenticador gratuito no celular: Google Authenticator, Microsoft Authenticator ou Authy.
        </p>
        <div><Botao onClick={comecar} disabled={ocupado}>{ocupado ? "Preparando…" : "Ativar verificação em duas etapas"}</Botao></div>
      </div>
    );
  }

  return (
    <form onSubmit={confirmar} className="flex flex-col gap-4">
      {erro && <Alerta>{erro}</Alerta>}
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>No aplicativo autenticador, toque em <b>adicionar</b> e leia o QR Code abaixo.</li>
        <li>Digite o código de 6 números que aparecer para AutoSyn.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element -- QR Code gerado pelo Supabase (data URL) */}
      <img src={cadastro.qr} alt="QR Code para o aplicativo autenticador" className="h-48 w-48 self-center rounded-lg bg-white p-2" />
      <details className="text-sm text-slate-600">
        <summary className="cursor-pointer font-semibold">Não consegue ler o QR Code?</summary>
        <p className="mt-2">Digite esta chave no aplicativo:</p>
        <code className="mt-1 block break-all rounded-lg bg-slate-100 p-2 font-mono text-slate-800 select-all">{cadastro.segredo}</code>
      </details>
      <Campo rotulo="Código do aplicativo" name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required placeholder="000000" />
      <div className="flex gap-2">
        <Botao type="submit" disabled={ocupado}>{ocupado ? "Conferindo…" : "Confirmar e ativar"}</Botao>
        <Botao type="button" variante="fantasma" onClick={() => setCadastro(null)} disabled={ocupado}>Cancelar</Botao>
      </div>
    </form>
  );
}
