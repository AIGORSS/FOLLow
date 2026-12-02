import { z } from "zod";
import type { Avaria, ItemChecklist, ModeloChecklist } from "@/lib/tipos";

/** Agrupa itens por categoria, preservando a ordem de aparição. */
export function agruparPorCategoria<T extends { categoria: string }>(itens: T[]): [string, (T & { indice: number })[]][] {
  const grupos = new Map<string, (T & { indice: number })[]>();
  itens.forEach((item, indice) => {
    const lista = grupos.get(item.categoria) ?? [];
    lista.push({ ...item, indice });
    grupos.set(item.categoria, lista);
  });
  return [...grupos.entries()];
}

export function resumoItens(itens: ItemChecklist[]) {
  const r = { total: itens.length, ok: 0, avaria: 0, ausente: 0, pendente: 0 };
  for (const i of itens) {
    if (i.situacao === "ok") r.ok++;
    else if (i.situacao === "avaria") r.avaria++;
    else if (i.situacao === "ausente") r.ausente++;
    else r.pendente++;
  }
  return r;
}

/** Cria os itens de um check-list novo a partir do modelo. */
export const itensDoModelo = (modelo: Pick<ModeloChecklist, "itens">): ItemChecklist[] =>
  modelo.itens.map((i) => ({ categoria: i.categoria, item: i.item, situacao: null }));

/**
 * Texto editável do modelo: uma linha por item, no formato "Categoria: Item".
 * Linhas sem ":" usam a última categoria vista.
 */
export function textoParaItensModelo(texto: string): { categoria: string; item: string }[] {
  const itens: { categoria: string; item: string }[] = [];
  let categoriaAtual = "Geral";
  for (const bruta of texto.split("\n")) {
    const linha = bruta.trim();
    if (!linha) continue;
    const pos = linha.indexOf(":");
    if (pos > 0) {
      const categoria = linha.slice(0, pos).trim();
      const item = linha.slice(pos + 1).trim();
      categoriaAtual = categoria || categoriaAtual;
      if (item) itens.push({ categoria: categoriaAtual, item });
    } else {
      itens.push({ categoria: categoriaAtual, item: linha });
    }
  }
  return itens;
}

export const itensModeloParaTexto = (itens: { categoria: string; item: string }[]) =>
  itens.map((i) => `${i.categoria}: ${i.item}`).join("\n");

const textoCurto = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const esquemaDadosChecklist = z.object({
  km: z.number().int().min(0).max(9_999_999).nullable(),
  combustivel: z.union([z.literal(0), z.literal(25), z.literal(50), z.literal(75), z.literal(100)]).nullable(),
  itens: z
    .array(
      z.object({
        categoria: z.string().trim().min(1).max(80),
        item: z.string().trim().min(1).max(120),
        situacao: z.enum(["ok", "avaria", "ausente"]).nullable(),
        obs: z.string().trim().max(300).optional(),
      }),
    )
    .max(300),
  avarias: z
    .array(
      z.object({
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        tipo: z.enum(["risco", "amassado", "quebrado", "outro"]),
        descricao: z.string().trim().max(200),
      }),
    )
    .max(60),
  objetos: textoCurto(1000),
  observacoes: textoCurto(2000),
});

export type DadosChecklist = z.infer<typeof esquemaDadosChecklist>;

export const corAvaria: Record<Avaria["tipo"], string> = {
  risco: "#f59e0b",
  amassado: "#ea580c",
  quebrado: "#dc2626",
  outro: "#6366f1",
};
