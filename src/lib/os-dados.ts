import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Apontamento, Evento, Tarefa } from "@/lib/os";
import type { Papel } from "@/lib/tipos";
import type { Prioridade } from "@/lib/orcamento";

type Cliente = Awaited<ReturnType<typeof createClient>>;

export async function carregarPessoas(supabase: Cliente) {
  const { data } = await supabase.from("perfis").select("id, nome, papel, ativo").eq("ativo", true).order("nome");
  return (data ?? []) as { id: string; nome: string; papel: Papel; ativo: boolean }[];
}

/** Tarefas e cronômetros abertos de um ou mais atendimentos. */
export async function carregarTarefas(supabase: Cliente, atendimentoIds: string[]) {
  if (!atendimentoIds.length) return { tarefas: [] as Tarefa[], abertos: [] as Apontamento[] };
  const { data: tarefas } = await supabase
    .from("os_tarefas")
    .select("id, atendimento_id, orcamento_item_id, tipo, descricao, quantidade, status, mecanico_id, posicao, tempo_estimado_min, segundos_trabalhados, concluida_em")
    .in("atendimento_id", atendimentoIds)
    .order("posicao");
  const ids = (tarefas ?? []).map((t) => t.id);
  const { data: abertos } = ids.length
    ? await supabase.from("os_apontamentos").select("tarefa_id, mecanico_id, inicio").in("tarefa_id", ids).is("fim", null)
    : { data: [] };
  return { tarefas: (tarefas ?? []) as Tarefa[], abertos: (abertos ?? []) as Apontamento[] };
}

/** Linha do tempo com URLs temporárias (1 h) das fotos. */
export async function carregarEventos(supabase: Cliente, atendimentoId: string, nomes: Map<string, string>) {
  const { data } = await supabase
    .from("eventos_atendimento")
    .select("id, tipo, texto, status, foto_path, publico, autor_id, created_at")
    .eq("atendimento_id", atendimentoId)
    .order("created_at", { ascending: false })
    .limit(200);
  const eventos = (data ?? []) as Evento[];
  const caminhos = eventos.map((e) => e.foto_path).filter((p): p is string => Boolean(p));
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("checklists").createSignedUrls(caminhos, 3600)
    : { data: [] };
  return eventos.map((e) => ({
    ...e,
    url: e.foto_path ? assinadas?.find((a) => a.path === e.foto_path)?.signedUrl ?? null : null,
    autor: e.autor_id ? nomes.get(e.autor_id) ?? null : null,
  }));
}

export type ItemDecisao = { atendimento_id: string; descricao: string; tipo: "servico" | "peca"; prioridade: Prioridade };
export type Sugestao = {
  id: string; atendimento_id: string; tipo: "servico" | "peca"; descricao: string; prioridade: Prioridade;
  justificativa: string | null; situacao: "pendente" | "orcada" | "descartada"; criado_por: string | null; created_at: string;
  grupo: string | null; subgrupo: string | null; quantidade: number; foto_path: string | null;
  origem: "diagnostico" | "adicional"; motivo_descarte: string | null;
  /** URL assinada da foto (quando houver). */
  fotoUrl?: string | null;
};

const normalizar = (t: string) => t.trim().toLowerCase();

/**
 * O que o mecânico NÃO pode executar: itens aguardando a resposta do cliente e itens recusados
 * (sem os que foram aprovados depois, em outra versão).
 */
export async function carregarDecisoes(supabase: Cliente, atendimentoIds: string[]) {
  if (!atendimentoIds.length) return { aguardando: [] as ItemDecisao[], recusados: [] as ItemDecisao[] };
  const { data } = await supabase
    .from("orcamento_itens")
    .select("descricao, tipo, prioridade, aprovado, orcamentos!inner(atendimento_id, status)")
    .in("orcamentos.atendimento_id", atendimentoIds)
    .in("orcamentos.status", ["enviado", "aprovado", "aprovado_parcial", "recusado"])
    .order("ordem");
  type Linha = { descricao: string; tipo: "servico" | "peca"; prioridade: Prioridade; aprovado: boolean | null; orcamentos: { atendimento_id: string; status: string } };
  const linhas = (data ?? []) as unknown as Linha[];
  const aprovados = new Set(linhas.filter((l) => l.aprovado).map((l) => `${l.orcamentos.atendimento_id}|${normalizar(l.descricao)}`));
  const item = (l: Linha): ItemDecisao => ({ atendimento_id: l.orcamentos.atendimento_id, descricao: l.descricao, tipo: l.tipo, prioridade: l.prioridade });
  return {
    aguardando: linhas.filter((l) => l.orcamentos.status === "enviado").map(item),
    recusados: linhas
      .filter((l) => ["aprovado_parcial", "recusado"].includes(l.orcamentos.status) && l.aprovado === false
        && !aprovados.has(`${l.orcamentos.atendimento_id}|${normalizar(l.descricao)}`))
      .map(item),
  };
}

export async function carregarSugestoes(supabase: Cliente, atendimentoIds: string[], apenasPendentes = false) {
  if (!atendimentoIds.length) return [] as Sugestao[];
  let q = supabase
    .from("sugestoes_servico")
    .select("id, atendimento_id, tipo, descricao, prioridade, justificativa, situacao, criado_por, created_at, grupo, subgrupo, quantidade, foto_path, origem, motivo_descarte")
    .in("atendimento_id", atendimentoIds)
    .order("created_at");
  if (apenasPendentes) q = q.eq("situacao", "pendente");
  const { data } = await q;
  const lista = ((data ?? []) as Sugestao[]).map((s) => ({ ...s, quantidade: Number(s.quantidade) }));
  const caminhos = lista.map((s) => s.foto_path).filter((p): p is string => Boolean(p));
  if (!caminhos.length) return lista;
  const { data: assinadas } = await supabase.storage.from("checklists").createSignedUrls(caminhos, 3600);
  return lista.map((s) => ({ ...s, fotoUrl: s.foto_path ? assinadas?.find((a) => a.path === s.foto_path)?.signedUrl ?? null : null }));
}
