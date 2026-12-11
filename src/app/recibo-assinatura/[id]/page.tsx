import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { valorPorExtenso } from "@/lib/financeiro";
import { FORMAS_PAGAMENTO, dataBR } from "@/lib/licenca";
import { formatarDocumento, formatarTelefone } from "@/lib/validacao";
import { BotaoImprimir } from "@/app/c/[token]/imprimir";

export const metadata: Metadata = { title: "Recibo da assinatura", robots: { index: false, follow: false } };

type Recibo = {
  numero: string; valor: number; meses: number; pago_em: string; forma: string; observacao: string | null;
  validade_antes: string | null; validade_nova: string;
  oficina: { nome: string; cnpj: string | null; cidade: string | null };
  emissor: { nome: string; documento: string | null; whatsapp: string | null };
};

/** Recibo do pagamento da assinatura do AutoSyn: para o dono da oficina e para a plataforma. */
export default async function ReciboAssinatura({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await obterSessao();
  const { data } = await supabase.rpc("recibo_assinatura", { p_pagamento: id });
  const r = data as Recibo | null;
  if (!r) notFound();
  const valor = Number(r.valor);
  const forma = FORMAS_PAGAMENTO.find((f) => f.valor === r.forma)?.rotulo ?? r.forma;
  const inicio = r.validade_antes && r.validade_antes >= r.pago_em ? r.validade_antes : r.pago_em;
  const dataRecibo = new Date(`${r.pago_em}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  const doc = r.emissor.documento?.replace(/\D/g, "") ?? "";

  return (
    <main className="mx-auto max-w-2xl bg-white px-4 py-6 text-slate-900 print:max-w-none print:p-0">
      <header className="mb-6 flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
        <div>
          <p className="text-xl font-bold">{r.emissor.nome}</p>
          <p className="text-sm text-slate-600">
            {[doc && `${doc.length === 14 ? "CNPJ" : "CPF"} ${formatarDocumento(doc)}`, r.emissor.whatsapp && formatarTelefone(r.emissor.whatsapp)].filter(Boolean).join(" · ")}
          </p>
        </div>
        <BotaoImprimir />
      </header>

      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-wide">RECIBO</h1>
        <p className="text-sm text-slate-600">Nº {r.numero}</p>
      </div>
      <p className="mb-6 rounded-lg border-2 border-slate-800 px-4 py-3 text-right text-2xl font-bold tabular-nums">{moeda(valor)}</p>

      <p className="mb-6 leading-relaxed">
        Recebemos de <strong>{r.oficina.nome}</strong>
        {r.oficina.cnpj && <>, CNPJ {formatarDocumento(r.oficina.cnpj)}</>}
        {r.oficina.cidade && <>, {r.oficina.cidade}</>}, a importância de <strong>{moeda(valor)}</strong> ({valorPorExtenso(valor)}),
        referente à assinatura do sistema AutoSyn por {r.meses} {r.meses === 1 ? "mês" : "meses"}, de {dataBR(inicio)} a {dataBR(r.validade_nova)}.
      </p>

      <table className="mb-8 w-full border-collapse text-sm">
        <tbody>
          <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-600">Data do pagamento</td><td className="py-1.5 text-right">{dataBR(r.pago_em)}</td></tr>
          <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-600">Forma</td><td className="py-1.5 text-right">{forma}</td></tr>
          <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-600">Licença válida até</td><td className="py-1.5 text-right">{dataBR(r.validade_nova)}</td></tr>
          {r.observacao && <tr className="border-b border-slate-200"><td className="py-1.5 text-slate-600">Observação</td><td className="py-1.5 text-right">{r.observacao}</td></tr>}
        </tbody>
      </table>

      <p className="mb-16 text-right text-sm">{dataRecibo}.</p>
      <div className="mx-auto w-72 border-t border-slate-500 pt-1 text-center text-sm">{r.emissor.nome}</div>
    </main>
  );
}
