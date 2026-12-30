"use client";

import { useActionState } from "react";
import { pagarAssinatura, type EstadoPagamento } from "@/app/(app)/ajustes/pagamento-actions";
import { CICLOS } from "@/lib/licenca";
import { moeda } from "@/lib/orcamento";

export type CobrancaAberta = { valor: number; meses: number; vencimento: string; status: "pendente" | "vencida"; link: string };
export type Pagamento = { ciclo: number; tem_documento: boolean; valores: Record<string, number>; aberta: CobrancaAberta | null };

const dataBR = (iso: string) => iso.split("-").reverse().join("/");

/** Pagamento da assinatura pelo Asaas: abre a cobrança em aberto ou gera uma nova. */
export function PagarAssinatura({ pagamento }: { pagamento: Pagamento }) {
  const { aberta: cobranca, ciclo, tem_documento: temDocumento, valores } = pagamento;
  const [estado, enviar, pendente] = useActionState<EstadoPagamento, FormData>(pagarAssinatura, {});
  if (cobranca) {
    return (
      <div className={`mt-4 rounded-lg p-3 text-sm ${cobranca.status === "vencida" ? "bg-red-50 text-red-950" : "bg-marca-50 text-slate-900"}`}>
        <p className="font-semibold">
          {cobranca.status === "vencida" ? "Pagamento vencido" : "Pagamento em aberto"}: {moeda(cobranca.valor)} ·{" "}
          {cobranca.meses} {cobranca.meses === 1 ? "mês" : "meses"} · vence {dataBR(cobranca.vencimento)}
        </p>
        <a href={cobranca.link} target="_blank" rel="noopener noreferrer"
          className="botao-3d mt-2 inline-flex min-h-11 items-center rounded-lg bg-marca-600 px-4 font-semibold text-white hover:bg-marca-700">
          Pagar agora (Pix, boleto ou cartão)
        </a>
        <p className="mt-2 text-xs text-slate-600">Assim que o pagamento cair, a assinatura é renovada sozinha.</p>
      </div>
    );
  }
  return (
    <form action={enviar} className="mt-4 rounded-lg border border-slate-200 p-3 text-sm">
      <p className="font-semibold">Pagar a assinatura</p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-slate-500">Período</span>
          <select name="meses" defaultValue={ciclo} className="min-h-11 rounded-lg border border-slate-300 px-3">
            {CICLOS.filter((c) => Number(valores[c.meses]) > 0).map((c) => (
              <option key={c.meses} value={c.meses}>{c.rotulo} · {moeda(Number(valores[c.meses]))}</option>
            ))}
          </select>
        </label>
        {!temDocumento && (
          <label className="flex flex-col gap-1">
            <span className="text-xs text-slate-500">CPF ou CNPJ de quem paga</span>
            <input name="documento" inputMode="numeric" required autoComplete="off" className="min-h-11 rounded-lg border border-slate-300 px-3" />
          </label>
        )}
        <button disabled={pendente} className="botao-3d min-h-11 rounded-lg bg-marca-600 px-4 font-semibold text-white hover:bg-marca-700 disabled:opacity-60">
          {pendente ? "Gerando…" : "Pagar com Pix, boleto ou cartão"}
        </button>
      </div>
      {estado.erro && <p role="alert" className="mt-2 text-sm text-red-700">{estado.erro}</p>}
      <p className="mt-2 text-xs text-slate-500">O pagamento é feito na página segura do Asaas. A assinatura renova sozinha quando o pagamento cair.</p>
    </form>
  );
}
