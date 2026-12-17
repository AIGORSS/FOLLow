"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { excluirDespesa, pagarDespesa, reabrirDespesa } from "./actions";
import { avisar } from "@/components/toast";
import { moeda } from "@/lib/orcamento";
import { dataBR } from "@/lib/pos-venda";
import { NOMES_CATEGORIA, type Despesa, type SituacaoDespesa } from "@/lib/financeiro";
import { NOMES_FORMA, type FormaPagamento } from "@/lib/os";
import { MaisAcoes } from "@/components/mais-acoes";

const ROTULO: Record<SituacaoDespesa, { texto: string; cor: string }> = {
  vencida: { texto: "Vencida", cor: "bg-red-100 text-red-800" },
  hoje: { texto: "Vence hoje", cor: "bg-amber-100 text-amber-800" },
  a_vencer: { texto: "A vencer", cor: "bg-slate-100 text-slate-700" },
  paga: { texto: "Paga", cor: "bg-green-100 text-green-800" },
};

/** Linha de uma conta a pagar: pagar (escolhendo a forma), reabrir ou excluir. */
export function LinhaConta({ d, situacao, podeExcluir }: { d: Despesa; situacao: SituacaoDespesa; podeExcluir: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [pagando, setPagando] = useState(false);
  const [forma, setForma] = useState<FormaPagamento>("pix");

  const executar = (acao: () => Promise<{ erro?: string }>, ok: string) =>
    iniciar(async () => {
      const r = await acao();
      if (r.erro) avisar(r.erro, "erro");
      else { avisar(ok); setPagando(false); }
      router.refresh();
    });

  const r = ROTULO[situacao];
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-sm">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{d.descricao}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.cor}`}>{r.texto}</span>
        </p>
        <p className="text-slate-500">
          {NOMES_CATEGORIA[d.categoria]}
          {d.fornecedores?.nome && ` · ${d.fornecedores.nome}`}
          {d.pago_em ? ` · paga em ${dataBR(d.pago_em)}${d.forma ? ` (${NOMES_FORMA[d.forma]})` : ""}` : ` · vence ${dataBR(d.vencimento)}`}
          {d.observacao && ` · ${d.observacao}`}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <span className="mr-1 font-semibold tabular-nums">{moeda(Number(d.valor))}</span>
        {situacao === "paga" ? (
          <MaisAcoes rotulo={`Mais ações para ${d.descricao}`}>
            <button type="button" disabled={pendente} className="flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm hover:bg-slate-100"
              onClick={() => executar(() => reabrirDespesa(d.id), "Despesa voltou para a pagar.")}>
              Desfazer pagamento
            </button>
          </MaisAcoes>
        ) : pagando ? (
          <>
            <label className="sr-only" htmlFor={`forma-${d.id}`}>Pago com</label>
            <select id={`forma-${d.id}`} value={forma} onChange={(e) => setForma(e.target.value as FormaPagamento)}
              className="min-h-11 campo-moderno px-2 text-sm">
              {(Object.keys(NOMES_FORMA) as FormaPagamento[]).map((f) => <option key={f} value={f}>{NOMES_FORMA[f]}</option>)}
            </select>
            <button type="button" disabled={pendente} className="min-h-11 rounded-lg bg-green-700 px-4 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-60"
              onClick={() => executar(() => pagarDespesa(d.id, forma), "Pagamento registrado.")}>
              Confirmar
            </button>
            <button type="button" className="min-h-11 px-2 text-sm text-slate-600 underline" onClick={() => setPagando(false)}>Cancelar</button>
          </>
        ) : (
          <>
            <button type="button" className="botao-3d botao-3d-claro min-h-11 rounded-lg border border-green-700 px-4 text-sm font-semibold text-green-800 hover:bg-green-50"
              onClick={() => setPagando(true)}>
              Pagar
            </button>
            {podeExcluir && (
              <MaisAcoes rotulo={`Mais ações para ${d.descricao}`}>
                <button type="button" disabled={pendente} className="flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm text-red-700 hover:bg-red-50"
                  onClick={() => { if (confirm(`Excluir "${d.descricao}"? A exclusão fica registrada.`)) executar(() => excluirDespesa(d.id), "Despesa excluída."); }}>
                  Excluir
                </button>
              </MaisAcoes>
            )}
          </>
        )}
      </div>
    </li>
  );
}
