// Remove do Storage os arquivos de oficinas que não existem mais.
// Sem "server-only" e sem alias "@/" para poder ser usado também pelo script
// scripts/limpar-storage.ts. Exige um cliente com a chave secreta (service role).
import type { SupabaseClient } from "@supabase/supabase-js";

export const BUCKET_CHECKLISTS = "checklists";
const LOTE_MAXIMO = 1000;

export type ResultadoLimpeza = {
  /** Caminhos removidos (ou que seriam removidos, em simulação). */
  arquivos: string[];
  simulacao: boolean;
};

/** Primeira pasta de cada caminho: o id da oficina (ou o nome do arquivo solto na raiz). */
export function pastasDe(arquivos: string[]): string[] {
  return [...new Set(arquivos.map((a) => a.split("/")[0]))].sort();
}

/**
 * Lista (pela função `storage_arquivos_orfaos`) e remove os arquivos do bucket
 * `checklists` cuja primeira pasta não é o id de uma oficina existente.
 * Em `simular`, só devolve o primeiro lote, sem remover nada.
 */
export async function limparArquivosOrfaos(
  admin: SupabaseClient,
  { simular = false, lote = LOTE_MAXIMO, maxLotes = 100 }: { simular?: boolean; lote?: number; maxLotes?: number } = {},
): Promise<ResultadoLimpeza> {
  const arquivos: string[] = [];
  for (let i = 0; i < maxLotes; i++) {
    const { data, error } = await admin.rpc("storage_arquivos_orfaos", { p_limite: lote });
    if (error) throw new Error(`Falha ao listar arquivos órfãos: ${error.message}`);
    const caminhos = ((data ?? []) as string[]).filter(Boolean);
    if (simular) return { arquivos: caminhos, simulacao: true };
    if (caminhos.length === 0) break;

    const { data: removidos, error: erroRemocao } = await admin.storage.from(BUCKET_CHECKLISTS).remove(caminhos);
    if (erroRemocao) throw new Error(`Falha ao remover arquivos: ${erroRemocao.message}`);
    const nomes = (removidos ?? []).map((r) => r.name);
    arquivos.push(...nomes);
    // A API não removeu o lote inteiro: parar para não repetir o mesmo lote para sempre.
    if (nomes.length < caminhos.length) {
      const faltando = caminhos.filter((c) => !nomes.includes(c));
      throw new Error(`O Storage não removeu ${faltando.length} arquivo(s), ex.: ${faltando[0]}`);
    }
    if (caminhos.length < lote) break;
  }
  return { arquivos, simulacao: false };
}
