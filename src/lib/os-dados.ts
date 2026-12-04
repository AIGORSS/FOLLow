import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { Apontamento, Evento, Tarefa } from "@/lib/os";
import type { Papel } from "@/lib/tipos";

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
