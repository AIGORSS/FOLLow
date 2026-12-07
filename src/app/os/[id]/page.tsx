import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil } from "@/lib/sessao";
import { dataHora, duracao } from "@/lib/os";
import { carregarPessoas, carregarTarefas } from "@/lib/os-dados";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { Placa } from "@/components/ui";
import { BotaoImprimir } from "@/app/c/[token]/imprimir";
import { rotuloBox } from "@/lib/texto";

export const metadata: Metadata = { title: "Ordem de serviço", robots: { index: false, follow: false } };

type Linha = {
  id: string; numero: number; status: StatusAtendimento; created_at: string; relato_cliente: string | null;
  mecanico_id: string | null; box: string | null; previsao_entrega: string | null;
  clientes: { nome: string; telefone: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null; km_atual: number | null } | null;
  oficinas: { nome: string; telefone: string | null; endereco: string | null; cnpj: string | null } | null;
};

/** OS para imprimir e deixar no carro (ou salvar em PDF). Exige login. */
export default async function ImprimirOS({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await exigirPerfil();
  const { data } = await supabase
    .from("atendimentos")
    .select("id, numero, status, created_at, relato_cliente, mecanico_id, box, previsao_entrega, clientes(nome, telefone), veiculos(placa, marca, modelo, ano, cor, km_atual), oficinas(nome, telefone, endereco, cnpj)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const a = data as unknown as Linha;
  const [pessoas, { tarefas }, { data: km }] = await Promise.all([
    carregarPessoas(supabase),
    carregarTarefas(supabase, [id]),
    supabase.from("checklists").select("km, combustivel").eq("atendimento_id", id).eq("tipo", "entrada").maybeSingle(),
  ]);
  const nome = (pid: string | null) => pessoas.find((p) => p.id === pid)?.nome ?? "";
  const servicos = tarefas.filter((t) => t.tipo === "servico");
  const pecas = tarefas.filter((t) => t.tipo === "peca");
  const v = a.veiculos;

  return (
    <main className="mx-auto max-w-3xl bg-white px-4 py-6 print:max-w-none print:p-0 print:text-[12px]">
      <header className="mb-4 flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
        <div>
          <p className="text-xl font-bold">{a.oficinas?.nome}</p>
          <p className="text-sm text-slate-600">
            {[formatarTelefone(a.oficinas?.telefone ?? null), a.oficinas?.endereco].filter(Boolean).join(" · ")}
          </p>
        </div>
        <BotaoImprimir />
      </header>

      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">Ordem de serviço nº {a.numero}</h1>
        <p className="text-sm text-slate-600">Aberta em {dataHora(a.created_at)} · {NOMES_STATUS[a.status]}</p>
      </div>

      <section className="mb-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-300 p-3 text-sm">
        <div>
          <p className="text-xs uppercase text-slate-500">Veículo</p>
          {v && <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><Placa valor={formatarPlaca(v.placa)} /> {[v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ")}</p>}
          <p className="mt-1">KM: {km?.km?.toLocaleString("pt-BR") ?? v?.km_atual?.toLocaleString("pt-BR") ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-slate-500">Cliente</p>
          <p className="font-medium">{a.clientes?.nome}</p>
          <p>{formatarTelefone(a.clientes?.telefone ?? null)}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-slate-500">Responsável</p>
          <p>{nome(a.mecanico_id) || "—"}{a.box ? ` · ${rotuloBox(a.box)}` : ""}</p>
        </div>
        <div>
          <p className="text-xs uppercase text-slate-500">Previsão de entrega</p>
          <p>{a.previsao_entrega ? dataHora(a.previsao_entrega) : "—"}</p>
        </div>
        {a.relato_cliente && (
          <div className="col-span-2">
            <p className="text-xs uppercase text-slate-500">Relato do cliente</p>
            <p className="whitespace-pre-line">{a.relato_cliente}</p>
          </div>
        )}
      </section>

      <h2 className="mb-2 font-semibold">Serviços</h2>
      <table className="mb-4 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase text-slate-500">
            <th className="w-8 py-1">✓</th><th className="py-1">Serviço</th><th className="py-1">Mecânico</th><th className="py-1 text-right">Previsto</th><th className="py-1 text-right">Gasto</th>
          </tr>
        </thead>
        <tbody>
          {servicos.map((t) => (
            <tr key={t.id} className="border-b border-slate-200">
              <td className="py-1.5">{t.status === "concluida" ? "☑" : "☐"}</td>
              <td className="py-1.5">{t.descricao}</td>
              <td className="py-1.5">{nome(t.mecanico_id)}</td>
              <td className="py-1.5 text-right">{t.tempo_estimado_min ? duracao(t.tempo_estimado_min * 60) : ""}</td>
              <td className="py-1.5 text-right">{t.segundos_trabalhados ? duracao(t.segundos_trabalhados) : ""}</td>
            </tr>
          ))}
          {servicos.length === 0 && <tr><td colSpan={5} className="py-2 text-slate-500">Nenhum serviço.</td></tr>}
        </tbody>
      </table>

      {pecas.length > 0 && (
        <>
          <h2 className="mb-2 font-semibold">Peças</h2>
          <table className="mb-4 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-300 text-left text-xs uppercase text-slate-500">
                <th className="w-8 py-1">✓</th><th className="py-1">Peça</th><th className="py-1 text-right">Qtd.</th>
              </tr>
            </thead>
            <tbody>
              {pecas.map((t) => (
                <tr key={t.id} className="border-b border-slate-200">
                  <td className="py-1.5">{t.status === "concluida" ? "☑" : "☐"}</td>
                  <td className="py-1.5">{t.descricao}</td>
                  <td className="py-1.5 text-right">{Number(t.quantidade).toLocaleString("pt-BR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="mb-2 font-semibold">Observações do mecânico</h2>
      <div className="mb-8 h-24 rounded-lg border border-slate-300" />

      <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs text-slate-600">
        <div className="border-t border-slate-400 pt-1">Mecânico responsável</div>
        <div className="border-t border-slate-400 pt-1">Controle de qualidade</div>
      </div>
    </main>
  );
}
