// Remove do Storage as fotos e vídeos cujo prazo de guarda (Ajustes → Privacidade) venceu.
// Funciona com o cliente do administrador logado (só a oficina dele) ou com o cliente
// administrativo da rotina diária (todas as oficinas, `oficinaId` nulo).
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET_CHECKLISTS } from "./limpeza-storage";

export type ResultadoRetencao = { arquivos: number; atendimentos: number };

export async function removerMidiasVencidas(
  supabase: SupabaseClient, oficinaId: string | null, { lote = 500, maxLotes = 20 } = {},
): Promise<ResultadoRetencao> {
  let arquivos = 0;
  for (let i = 0; i < maxLotes; i++) {
    const { data, error } = await supabase.rpc("midias_vencidas", { p_oficina: oficinaId, p_limite: lote });
    if (error) throw new Error(`Falha ao listar fotos vencidas: ${error.message}`);
    const caminhos = ((data ?? []) as string[]).filter(Boolean);
    if (!caminhos.length) break;
    const { data: removidos, error: erro } = await supabase.storage.from(BUCKET_CHECKLISTS).remove(caminhos);
    if (erro) throw new Error(`Falha ao remover fotos: ${erro.message}`);
    const n = (removidos ?? []).length;
    arquivos += n;
    // Nada removido (sem permissão no Storage): parar para não repetir o mesmo lote.
    if (n === 0) throw new Error("O Storage não removeu os arquivos vencidos");
    if (caminhos.length < lote) break;
  }
  const { data: marcados, error } = await supabase.rpc("marcar_midia_removida", { p_oficina: oficinaId });
  if (error) throw new Error(`Falha ao registrar a remoção: ${error.message}`);
  return { arquivos, atendimentos: Number(marcados ?? 0) };
}
