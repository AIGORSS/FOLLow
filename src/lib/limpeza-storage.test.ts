import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { limparArquivosOrfaos, pastasDe } from "./limpeza-storage";

/** Simula o banco + Storage: `storage_arquivos_orfaos` devolve o que ainda não foi removido. */
function falso(orfaos: string[], { removeSo }: { removeSo?: (p: string) => boolean } = {}) {
  const restantes = new Set(orfaos);
  const remove = vi.fn(async (caminhos: string[]) => {
    const ok = caminhos.filter((c) => (removeSo ? removeSo(c) : true));
    ok.forEach((c) => restantes.delete(c));
    return { data: ok.map((name) => ({ name })), error: null };
  });
  const rpc = vi.fn(async (_fn: string, { p_limite }: { p_limite: number }) => ({
    data: [...restantes].sort().slice(0, p_limite),
    error: null,
  }));
  const cliente = { rpc, storage: { from: () => ({ remove }) } } as unknown as SupabaseClient;
  return { cliente, rpc, remove, restantes };
}

const A = "9b74fbd8-cf2b-4736-ae7c-1f2c6ad41777";
const B = "e9048e74-b14e-4da3-9644-baceb753c0f8";

describe("limparArquivosOrfaos", () => {
  it("remove todos os órfãos em lotes", async () => {
    const arquivos = [`${A}/ck/foto.jpg`, `${A}/ck/assinatura.png`, `${A}/servico/at/f1.jpg`, `${B}/ck/foto.jpg`, "solto.jpg"];
    const f = falso(arquivos);
    const r = await limparArquivosOrfaos(f.cliente, { lote: 2 });
    expect(r.simulacao).toBe(false);
    expect(r.arquivos.sort()).toEqual([...arquivos].sort());
    expect(f.restantes.size).toBe(0);
    expect(f.remove).toHaveBeenCalledTimes(3);
  });

  it("em simulação não remove nada", async () => {
    const f = falso([`${A}/x.jpg`]);
    const r = await limparArquivosOrfaos(f.cliente, { simular: true });
    expect(r).toEqual({ arquivos: [`${A}/x.jpg`], simulacao: true });
    expect(f.remove).not.toHaveBeenCalled();
  });

  it("sem órfãos não chama o Storage", async () => {
    const f = falso([]);
    expect((await limparArquivosOrfaos(f.cliente)).arquivos).toEqual([]);
    expect(f.remove).not.toHaveBeenCalled();
  });

  it("falha (em vez de repetir para sempre) se o Storage não remover um arquivo", async () => {
    const f = falso([`${A}/a.jpg`, `${A}/b.jpg`], { removeSo: (p) => p.endsWith("a.jpg") });
    await expect(limparArquivosOrfaos(f.cliente)).rejects.toThrow("não removeu 1 arquivo");
  });

  it("propaga erro da listagem", async () => {
    const cliente = { rpc: async () => ({ data: null, error: { message: "permission denied" } }) } as unknown as SupabaseClient;
    await expect(limparArquivosOrfaos(cliente)).rejects.toThrow("permission denied");
  });
});

describe("pastasDe", () => {
  it("agrupa pela primeira pasta", () => {
    expect(pastasDe([`${B}/x/1.jpg`, `${A}/servico/a/2.jpg`, `${A}/c/3.jpg`])).toEqual([A, B]);
  });
});
