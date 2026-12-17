import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { FORMAS_PAGAMENTO, dataBR } from "@/lib/licenca";
import { Alerta, Cartao, CabecalhoPainel } from "@/components/ui";

export const metadata: Metadata = { title: "Plataforma · financeiro" };

type Financeiro = {
  mrr: number; pagantes: number; em_teste: number; inadimplentes: number; inadimplencia_valor: number;
  previsao_30: number; previsao_30_qtd: number; novos_pagantes_mes: number; cancelamentos_mes: number;
  meses: { mes: string; valor: number; pagamentos: number }[]; formas: Record<string, number>;
};
type Pagamento = {
  id: string; oficina_id: string; pago_em: string; oficina: string; valor: number; meses: number; forma: string; observacao: string | null;
  validade_nova: string;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const rotuloMes = (iso: string) => { const [a, m] = iso.split("-"); return `${MESES[Number(m) - 1]}/${a.slice(2)}`; };
const DATA = /^\d{4}-\d{2}-\d{2}$/;

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string | number; detalhe?: string }) {
  return (
    <Cartao className="h-full !p-4">
      <p className="text-sm text-slate-600">{rotulo}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </Cartao>
  );
}

export default async function PaginaFinanceiro({ searchParams }: { searchParams: Promise<{ de?: string; ate?: string }> }) {
  const p = await searchParams;
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const de = p.de && DATA.test(p.de) ? p.de : `${hoje.slice(0, 4)}-01-01`;
  const ate = p.ate && DATA.test(p.ate) ? p.ate : hoje;
  const { supabase } = await obterSessao();
  const [{ data: f, error }, { data: pg }] = await Promise.all([
    supabase.rpc("plataforma_financeiro"),
    supabase.rpc("plataforma_pagamentos", { p_inicio: de, p_fim: ate }),
  ]);
  const fin = f as Financeiro | null;
  const pagamentos = (pg ?? []) as Pagamento[];
  const totalPeriodo = pagamentos.reduce((s, g) => s + Number(g.valor), 0);
  const maior = Math.max(1, ...(fin?.meses ?? []).map((m) => Number(m.valor)));
  const nomeForma = Object.fromEntries(FORMAS_PAGAMENTO.map((x) => [x.valor, x.rotulo])) as Record<string, string>;
  const formas = Object.entries(fin?.formas ?? {}).sort((a, b) => b[1] - a[1]);
  const totalFormas = formas.reduce((s, [, v]) => s + Number(v), 0) || 1;
  const ticket = fin && fin.pagantes ? fin.mrr / fin.pagantes : 0;
  const churn = fin && fin.pagantes + fin.cancelamentos_mes ? (fin.cancelamentos_mes / (fin.pagantes + fin.cancelamentos_mes)) * 100 : 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Financeiro</h1>
        <p className="mt-1 text-sm text-slate-600">Receita recorrente, inadimplência, previsão e todos os recebimentos.</p>
      </div>
      {error && <Alerta>{error.message}</Alerta>}
      {fin && (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Numero rotulo="Receita mensal (MRR)" valor={moeda(fin.mrr)} detalhe={`${fin.pagantes} pagantes · ticket médio ${moeda(ticket)}`} />
          <Numero rotulo="A receber em 30 dias" valor={moeda(fin.previsao_30)} detalhe={`${fin.previsao_30_qtd} renovações previstas`} />
          <Numero rotulo="Inadimplência" valor={moeda(fin.inadimplencia_valor)} detalhe={`${fin.inadimplentes} oficinas vencidas`} />
          <Numero rotulo="Neste mês" valor={`+${fin.novos_pagantes_mes} / −${fin.cancelamentos_mes}`}
            detalhe={`novos pagantes / perdidas · churn ${churn.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`} />
        </section>
      )}

      {fin && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Cartao className="lg:col-span-2">
            <CabecalhoPainel titulo="Recebido por mês" icone="grafico" tom="verde" className="mb-0" />
            <div className="mt-4 flex h-48 items-end gap-1.5" role="img" aria-label="Gráfico do valor recebido nos últimos 12 meses">
              {fin.meses.map((m) => (
                <div key={m.mes} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${rotuloMes(m.mes)}: ${moeda(m.valor)} em ${m.pagamentos} pagamentos`}>
                  <span className="hidden text-[10px] text-slate-500 sm:block">{m.valor ? Math.round(Number(m.valor)).toLocaleString("pt-BR") : ""}</span>
                  <div className="w-full rounded-t bg-marca-500" style={{ height: `${Math.max(Number(m.valor) ? 2 : 0, (Number(m.valor) / maior) * 85)}%` }} />
                  <span className="text-[10px] text-slate-600">{rotuloMes(m.mes)}</span>
                </div>
              ))}
            </div>
          </Cartao>
          <Cartao>
            <CabecalhoPainel titulo="Formas de pagamento" icone="dinheiro" tom="marca" className="mb-0" />
            <p className="text-xs text-slate-500">Últimos 12 meses</p>
            {formas.length === 0 ? <p className="mt-3 text-sm text-slate-500">Sem recebimentos.</p> : (
              <ul className="mt-3 flex flex-col gap-3 text-sm">
                {formas.map(([forma, v]) => (
                  <li key={forma}>
                    <div className="flex justify-between"><span>{nomeForma[forma] ?? forma}</span><span className="font-semibold">{moeda(v)}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-marca-500" style={{ width: `${(Number(v) / totalFormas) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <CabecalhoPainel titulo="Recebimentos" icone="dinheiro" tom="verde" className="mb-0" />
            <p className="text-sm text-slate-600">{pagamentos.length} no período · {moeda(totalPeriodo)}</p>
          </div>
          <form className="flex flex-wrap items-end gap-2">
            <label className="text-sm">De<input type="date" name="de" defaultValue={de} className="ml-1 min-h-10 rounded-lg border border-slate-300 px-2" /></label>
            <label className="text-sm">Até<input type="date" name="ate" defaultValue={ate} className="ml-1 min-h-10 rounded-lg border border-slate-300 px-2" /></label>
            <button className="botao-3d botao-3d-claro min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold hover:bg-slate-100">Filtrar</button>
            <a href={`/plataforma/financeiro/exportar?de=${de}&ate=${ate}`} className="flex min-h-10 items-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-3 text-sm font-semibold text-white hover:bg-marca-700">
              Exportar planilha (CSV)
            </a>
          </form>
        </div>
        {pagamentos.length === 0 ? <p className="text-sm text-slate-500">Nenhum pagamento no período.</p> : (
          <div className="overflow-x-auto painel">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-3">Data</th><th className="px-4 py-3">Oficina</th><th className="px-4 py-3">Valor</th><th className="px-4 py-3">Forma</th><th className="px-4 py-3">Período</th><th className="px-4 py-3">Recibo</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagamentos.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2">{dataBR(g.pago_em)}</td>
                    <td className="px-4 py-2"><Link href={`/plataforma/oficinas/${g.oficina_id}`} className="font-medium hover:underline">{g.oficina}</Link></td>
                    <td className="px-4 py-2 font-semibold">{moeda(g.valor)}</td>
                    <td className="px-4 py-2">{nomeForma[g.forma] ?? g.forma}</td>
                    <td className="px-4 py-2 text-slate-600">{g.meses} {g.meses === 1 ? "mês" : "meses"} · até {dataBR(g.validade_nova)}</td>
                    <td className="px-4 py-2"><a href={`/recibo-assinatura/${g.id}`} target="_blank" className="font-semibold text-marca-700 hover:underline">Abrir</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
