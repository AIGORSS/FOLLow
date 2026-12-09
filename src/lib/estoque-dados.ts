import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STATUS_ENCERRADOS } from "@/lib/tipos";
import type { PecaParaOs } from "@/lib/estoque";

type Linha = { quantidade: number; atendimentos: { numero: number } | null; orcamento_itens: { peca_id: string | null } | null };

/**
 * Peças do catálogo aprovadas nas OS em aberto que ainda não chegaram.
 * Com o cliente da sessão, o RLS limita à oficina; com o cliente administrativo, passe `oficinaId`.
 */
export async function carregarPecasParaOs(supabase: SupabaseClient, oficinaId?: string): Promise<PecaParaOs[]> {
  let consulta = supabase
    .from("os_tarefas")
    .select("quantidade, atendimentos!inner(numero, status), orcamento_itens!inner(peca_id)")
    .eq("tipo", "peca")
    .eq("status", "pendente")
    .not("atendimentos.status", "in", `(${STATUS_ENCERRADOS.join(",")})`)
    .not("orcamento_itens.peca_id", "is", null)
    .limit(2000);
  if (oficinaId) consulta = consulta.eq("oficina_id", oficinaId);
  const { data } = await consulta;
  return ((data ?? []) as unknown as Linha[])
    .filter((l) => l.orcamento_itens?.peca_id && l.atendimentos)
    .map((l) => ({ pecaId: l.orcamento_itens!.peca_id!, quantidade: Number(l.quantidade), numero: l.atendimentos!.numero }));
}
