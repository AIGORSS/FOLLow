import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { NOMES_FORMA, dataHora, type FormaPagamento } from "@/lib/os";
import { valorPorExtenso } from "@/lib/financeiro";
import { formatarDocumento, formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { BotaoImprimir } from "@/app/c/[token]/imprimir";

export const metadata: Metadata = { title: "Recibo", robots: { index: false, follow: false } };

type Linha = {
  id: string; numero: number;
  clientes: { nome: string; documento: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
  oficinas: { nome: string; telefone: string | null; endereco: string | null; cnpj: string | null } | null;
  pagamentos: { id: string; forma: FormaPagamento; valor: number; parcelas: number; recebido_em: string }[];
};

/** Recibo de pagamento do atendimento (todos os pagamentos, ou só um com ?pagamento=). Exige login. */
export default async function Recibo({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ pagamento?: string }>;
}) {
  const [{ id }, { pagamento }] = await Promise.all([params, searchParams]);
  const { supabase } = await exigirPerfil();
  const { data } = await supabase
    .from("atendimentos")
    .select("id, numero, clientes(nome, documento), veiculos(placa, marca, modelo), oficinas(nome, telefone, endereco, cnpj), pagamentos(id, forma, valor, parcelas, recebido_em)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const a = data as unknown as Linha;
  const ordenados = [...a.pagamentos].sort((x, y) => x.recebido_em.localeCompare(y.recebido_em));
  const pagamentos = ordenados.filter((p) => !pagamento || p.id === pagamento);
  if (pagamentos.length === 0) notFound();
  const total = Math.round(pagamentos.reduce((s, p) => s + Number(p.valor), 0) * 100) / 100;
  const ultimo = pagamentos[pagamentos.length - 1];
  const o = a.oficinas;
  const v = a.veiculos;
  const numero = pagamento ? `${a.numero}-${ordenados.findIndex((p) => p.id === pagamento) + 1}` : String(a.numero);
  const dataRecibo = new Date(ultimo.recebido_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "long", year: "numeric" });

  return (
    <main className="mx-auto max-w-2xl bg-white px-4 py-6 text-slate-900 print:max-w-none print:p-0">
      <header className="mb-6 flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
        <div>
          <p className="text-xl font-bold">{o?.nome}</p>
          <p className="text-sm text-slate-600">
            {[o?.cnpj && `CNPJ ${formatarDocumento(o.cnpj)}`, formatarTelefone(o?.telefone ?? null), o?.endereco].filter(Boolean).join(" · ")}
          </p>
        </div>
        <BotaoImprimir />
      </header>

      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-wide">RECIBO</h1>
        <p className="text-sm text-slate-600">Nº {numero}</p>
      </div>
      <p className="mb-6 rounded-lg border-2 border-slate-800 px-4 py-3 text-right text-2xl font-bold tabular-nums">{moeda(total)}</p>

      <p className="mb-6 leading-relaxed">
        Recebemos de <strong>{a.clientes?.nome ?? "cliente"}</strong>
        {a.clientes?.documento && <>, {a.clientes.documento.length === 14 ? "CNPJ" : "CPF"} {formatarDocumento(a.clientes.documento)}</>}
        , a importância de <strong>{moeda(total)}</strong> ({valorPorExtenso(total)}), referente aos serviços da ordem de serviço nº {a.numero}
        {v && <> no veículo {[v.marca, v.modelo].filter(Boolean).join(" ")} placa {formatarPlaca(v.placa)}</>}.
      </p>

      <table className="mb-8 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase text-slate-500">
            <th className="py-1">Data</th><th className="py-1">Forma</th><th className="py-1 text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {pagamentos.map((p) => (
            <tr key={p.id} className="border-b border-slate-200">
              <td className="py-1.5">{dataHora(p.recebido_em)}</td>
              <td className="py-1.5">{NOMES_FORMA[p.forma]}{p.parcelas > 1 ? ` em ${p.parcelas}x` : ""}</td>
              <td className="py-1.5 text-right tabular-nums">{moeda(Number(p.valor))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mb-16 text-right text-sm">{dataRecibo}.</p>
      <div className="mx-auto w-72 border-t border-slate-500 pt-1 text-center text-sm">{o?.nome}</div>
    </main>
  );
}
