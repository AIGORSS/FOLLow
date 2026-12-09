import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { atrasado, progressoTarefas, tempoNaEtapa } from "@/lib/os";
import { carregarPessoas, carregarTarefas } from "@/lib/os-dados";
import { STATUS_ENCERRADOS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Vazio } from "@/components/ui";
import { ListaAtendimentos, type LinhaAtendimento } from "./lista";

export const metadata: Metadata = { title: "Atendimentos" };

type Linha = {
  id: string;
  numero: number;
  status: StatusAtendimento;
  created_at: string;
  previsao_entrega: string | null;
  mecanico_id: string | null;
  box: string | null;
  relato_cliente: string | null;
  clientes: { nome: string; telefone: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null; ano: number | null; motorizacao: string | null } | null;
  checklists: { finalizado_em: string | null }[];
};
type Orc = { atendimento_id: string; versao: number; status: string; total: number; total_aprovado: number | null };

const dataCurta = (iso: string, comHora = false) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", ...(comHora ? { hour: "2-digit", minute: "2-digit" } : { year: "2-digit" }),
    timeZone: "America/Sao_Paulo",
  });

export default async function PaginaAtendimentos({ searchParams }: { searchParams: Promise<{ todos?: string; checklist?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const params = await searchParams;
  const todos = Boolean(params.todos);
  const editor = podeEditarCadastros(perfil.papel);

  let consulta = supabase
    .from("atendimentos")
    .select("id, numero, status, created_at, previsao_entrega, mecanico_id, box, relato_cliente, clientes(nome, telefone), veiculos(placa, marca, modelo, ano, motorizacao), checklists(finalizado_em)")
    .order("numero", { ascending: false })
    .limit(todos ? 300 : 200);
  if (!todos) consulta = consulta.not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`);
  const { data } = await consulta;
  const linhas = (data ?? []) as unknown as Linha[];
  const ids = linhas.map((l) => l.id);

  const [pessoas, { tarefas, abertos }, { data: eventos }, { data: orcs }] = await Promise.all([
    carregarPessoas(supabase),
    carregarTarefas(supabase, ids),
    ids.length
      ? supabase.from("eventos_atendimento").select("atendimento_id, created_at")
          .eq("tipo", "status").in("atendimento_id", ids).order("created_at", { ascending: false }).limit(3000)
      : Promise.resolve({ data: [] as { atendimento_id: string; created_at: string }[] }),
    ids.length && editor
      ? supabase.from("orcamentos").select("atendimento_id, versao, status, total, total_aprovado")
          .in("atendimento_id", ids).neq("status", "substituido").order("versao", { ascending: false })
      : Promise.resolve({ data: [] as Orc[] }),
  ]);
  const desde = new Map<string, string>();
  for (const e of eventos ?? []) if (!desde.has(e.atendimento_id)) desde.set(e.atendimento_id, e.created_at);
  const orcamento = new Map<string, Orc>();
  for (const o of (orcs ?? []) as Orc[]) if (!orcamento.has(o.atendimento_id)) orcamento.set(o.atendimento_id, o);
  const nomes = new Map(pessoas.map((p) => [p.id, p.nome.split(" ")[0]]));

  const lista: LinhaAtendimento[] = linhas.map((l) => {
    const minhas = tarefas.filter((t) => t.atendimento_id === l.id);
    const p = progressoTarefas(minhas);
    const o = orcamento.get(l.id);
    const encerrado = STATUS_ENCERRADOS.includes(l.status);
    return {
      id: l.id,
      numero: l.numero,
      status: l.status,
      entrada: dataCurta(l.created_at),
      entradaIso: l.created_at,
      previsao: l.previsao_entrega ? dataCurta(l.previsao_entrega, true) : null,
      previsaoIso: l.previsao_entrega,
      atrasado: atrasado(l.previsao_entrega, l.status),
      placa: l.veiculos ? formatarPlaca(l.veiculos.placa) : "—",
      marca: l.veiculos?.marca ?? null,
      modelo: l.veiculos?.modelo ?? "",
      detalhe: [l.veiculos?.motorizacao, l.veiculos?.ano].filter(Boolean).join(" · "),
      cliente: l.clientes?.nome ?? "",
      telefone: l.clientes?.telefone ?? null,
      telefoneFormatado: formatarTelefone(l.clientes?.telefone),
      relato: l.relato_cliente?.trim() || null,
      mecanicoId: l.mecanico_id,
      mecanico: l.mecanico_id ? nomes.get(l.mecanico_id) ?? null : null,
      box: l.box,
      semChecklist: !l.checklists.some((c) => c.finalizado_em),
      naEtapa: encerrado ? null : tempoNaEtapa(desde.get(l.id) ?? null, l.status),
      concluidas: p.concluidas,
      total: p.total,
      rodando: abertos.some((a) => minhas.some((t) => t.id === a.tarefa_id)),
      orcamento: o ? { status: o.status, valor: Number(o.total_aprovado ?? o.total) } : null,
    };
  });

  return (
    <>
      <Cabecalho
        titulo="Atendimentos"
        descricao={todos
          ? `${lista.length} atendimentos, incluindo entregues e cancelados`
          : `${lista.length} ${lista.length === 1 ? "veículo" : "veículos"} em atendimento na oficina`}
        acoes={editor && <span className="hidden md:block"><BotaoLink href="/atendimentos/novo">Novo atendimento</BotaoLink></span>}
      />
      {linhas.length === 0 && !todos ? (
        <Vazio titulo="Nenhum atendimento em aberto">Abra um atendimento quando o carro chegar na oficina.</Vazio>
      ) : (
        <ListaAtendimentos
          linhas={lista}
          todos={todos}
          editor={editor}
          eu={perfil.id}
          filtroInicial={params.checklist === "pendente" ? "sem_checklist" : "todos"}
          mecanicos={pessoas.filter((p) => lista.some((l) => l.mecanicoId === p.id)).map((p) => ({ id: p.id, nome: p.nome.split(" ")[0] }))}
        />
      )}
    </>
  );
}
