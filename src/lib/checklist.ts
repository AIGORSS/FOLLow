import { z } from "zod";
import type { Avaria, ItemChecklist, ModeloChecklist, SituacaoItem } from "@/lib/tipos";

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
  const r = { total: itens.length, ok: 0, atencao: 0, avaria: 0, ausente: 0, pendente: 0 };
  for (const i of itens) {
    if (i.situacao === "ok") r.ok++;
    else if (i.situacao === "atencao") r.atencao++;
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

const idCurto = z.string().regex(/^[a-z0-9]{1,16}$/);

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
        situacao: z.enum(["ok", "atencao", "avaria", "ausente"]).nullable(),
        obs: z.string().trim().max(300).optional(),
        orcado: z.boolean().optional(),
      }),
    )
    .max(300),
  avarias: z
    .array(
      z.object({
        id: idCurto.optional(),
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        tipo: z.enum(["risco", "amassado", "quebrado", "faltando", "outro"]),
        descricao: z.string().trim().max(200),
      }),
    )
    .max(60),
  pertences: z
    .array(
      z.object({
        id: idCurto,
        descricao: z.string().trim().min(1, "Descreva o pertence.").max(120),
        devolvido: z.boolean().nullable().optional(),
      }),
    )
    .max(50)
    .default([]),
  objetos: textoCurto(1000),
  observacoes: textoCurto(2000),
});

export type DadosChecklist = z.infer<typeof esquemaDadosChecklist>;

export const corAvaria: Record<Avaria["tipo"], string> = {
  risco: "#f59e0b",
  amassado: "#ea580c",
  quebrado: "#dc2626",
  faltando: "#0891b2",
  outro: "#6366f1",
};

/** Rótulos e cores dos estados de um item. "avaria" aparece como "Problema". */
export const SITUACOES: { valor: Exclude<SituacaoItem, null>; rotulo: string; texto: string }[] = [
  { valor: "ok", rotulo: "OK", texto: "text-green-700" },
  { valor: "atencao", rotulo: "Atenção", texto: "text-amber-700" },
  { valor: "avaria", rotulo: "Problema", texto: "text-red-700" },
  { valor: "ausente", rotulo: "Ausente", texto: "text-slate-600" },
];
export const rotuloSituacao = (s: SituacaoItem) => SITUACOES.find((x) => x.valor === s)?.rotulo ?? "—";

/** Fotos guiadas do veículo. As obrigatórias precisam existir para finalizar o check-list de entrada. */
export const POSICOES_FOTO = [
  { id: "frente", rotulo: "Frente", obrigatoria: true },
  { id: "traseira", rotulo: "Traseira", obrigatoria: true },
  { id: "lateral_esquerda", rotulo: "Lateral esquerda", obrigatoria: true },
  { id: "lateral_direita", rotulo: "Lateral direita", obrigatoria: true },
  { id: "painel", rotulo: "Painel (km e combustível)", obrigatoria: true },
  { id: "interior", rotulo: "Interior", obrigatoria: false },
  { id: "porta_malas", rotulo: "Porta-malas", obrigatoria: false },
] as const;

/** Posições obrigatórias ainda sem foto. */
export function posicoesFaltando(referencias: (string | null | undefined)[]) {
  const tem = new Set(referencias);
  return POSICOES_FOTO.filter((p) => p.obrigatoria && !tem.has(`slot:${p.id}`));
}

/** Identificador curto para avarias e pertences (vincula as fotos). */
export const novoId = () => Math.random().toString(36).slice(2, 10) || "x";

type Referenciavel = { referencia?: string | null };

/** Separa fotos por vínculo: posição, avaria, item, pertence e avulsas. */
export function agruparFotos<T extends Referenciavel>(fotos: T[]) {
  const por = (prefixo: string) => {
    const m = new Map<string, T[]>();
    for (const f of fotos) {
      if (!f.referencia?.startsWith(`${prefixo}:`)) continue;
      const chave = f.referencia.slice(prefixo.length + 1);
      m.set(chave, [...(m.get(chave) ?? []), f]);
    }
    return m;
  };
  return {
    posicao: por("slot"),
    avaria: por("avaria"),
    item: por("item"),
    pertence: por("pertence"),
    avulsas: fotos.filter((f) => !f.referencia),
  };
}

/** Legenda legível de uma foto vinculada. */
export function legendaFoto(
  referencia: string | null | undefined,
  dados: { itens: { item: string }[]; avarias: { id?: string }[]; pertences?: { id: string; descricao: string }[] | null },
): string | null {
  if (!referencia) return null;
  const [tipo, chave] = referencia.split(":");
  if (tipo === "slot") return POSICOES_FOTO.find((p) => p.id === chave)?.rotulo ?? null;
  if (tipo === "avaria") {
    const n = dados.avarias.findIndex((a) => a.id === chave);
    return n >= 0 ? `Avaria ${n + 1}` : "Avaria";
  }
  if (tipo === "item") return dados.itens[Number(chave)]?.item ?? null;
  if (tipo === "pertence") return dados.pertences?.find((p) => p.id === chave)?.descricao ?? "Pertence";
  return null;
}

/** Texto da marca d'água gravada na foto: data/hora local e placa. */
export function textoMarcaDagua(data: Date, placa: string | null) {
  const quando = data.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
  }).replace(",", "");
  return [quando, placa].filter(Boolean).join(" · ");
}
