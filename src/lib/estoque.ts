import { z } from "zod";
import { lerDecimal } from "@/lib/orcamento";

export type TipoMovimento = "entrada" | "saida" | "ajuste";
export type OrigemMovimento = "manual" | "compra_os" | "entrega";

export const NOMES_TIPO_MOVIMENTO: Record<TipoMovimento, string> = {
  entrada: "Entrada", saida: "Saída", ajuste: "Ajuste",
};
export const NOMES_ORIGEM: Record<OrigemMovimento, string> = {
  manual: "Lançamento manual", compra_os: "Comprada para a OS", entrega: "Baixa na entrega",
};

export type PecaEstoque = {
  id: string; descricao: string; codigo: string | null; marca: string | null;
  custo: number; estoque_atual: number; estoque_minimo: number;
};

/** A peça tem mínimo definido e o saldo chegou nele (ou abaixo). */
export const abaixoDoMinimo = (p: Pick<PecaEstoque, "estoque_atual" | "estoque_minimo">) =>
  Number(p.estoque_minimo) > 0 && Number(p.estoque_atual) <= Number(p.estoque_minimo);

/** Quanto comprar para o saldo voltar a 2× o mínimo (arredondado para cima, ao menos 1). */
export function sugestaoReposicao(p: Pick<PecaEstoque, "estoque_atual" | "estoque_minimo">): number {
  const alvo = Number(p.estoque_minimo) * 2;
  return Math.max(1, Math.ceil(alvo - Math.max(0, Number(p.estoque_atual))));
}

/** Formata quantidade sem casas quando inteira ("3", "2,5"). */
export const quantidade = (v: number | null | undefined) =>
  Number(v ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Texto do pedido ao fornecedor para o WhatsApp. */
export function mensagemPedido(
  fornecedor: string | null, oficina: string,
  itens: { descricao: string; codigo?: string | null; marca?: string | null; quantidade: number }[],
): string {
  const linhas = itens.map((i) => {
    const extra = [i.codigo && `cód. ${i.codigo}`, i.marca].filter(Boolean).join(" · ");
    return `• ${quantidade(i.quantidade)}× ${i.descricao}${extra ? ` (${extra})` : ""}`;
  });
  return [
    `Olá${fornecedor ? `, ${fornecedor}` : ""}! Aqui é da ${oficina}.`,
    "Gostaria de fazer um pedido:",
    "",
    ...linhas,
    "",
    "Pode me passar preço e prazo de entrega? Obrigado!",
  ].join("\n");
}

const qtd = z
  .string()
  .transform((t, ctx) => {
    const n = lerDecimal(t);
    if (n == null || !Number.isFinite(n)) {
      ctx.addIssue({ code: "custom", message: "Informe a quantidade" });
      return z.NEVER;
    }
    return Math.round(n * 100) / 100;
  });

const opcionalDecimal = z
  .string()
  .optional()
  .transform((t, ctx) => {
    if (!t?.trim()) return null;
    const n = lerDecimal(t);
    if (n == null || n < 0) {
      ctx.addIssue({ code: "custom", message: "Valor inválido" });
      return z.NEVER;
    }
    return n;
  });

/**
 * Formulário de movimento. A quantidade é sempre digitada positiva; no ajuste, o
 * usuário informa o saldo contado e a variação é calculada a partir do saldo atual.
 */
export const esquemaMovimento = z
  .object({
    peca_id: z.uuid("Peça inválida"),
    tipo: z.enum(["entrada", "saida", "ajuste"]),
    quantidade: qtd,
    custo_unitario: opcionalDecimal,
    fornecedor_id: z.union([z.uuid(), z.literal("")]).optional().transform((v) => v || null),
    observacao: z.string().trim().max(300, "Até 300 caracteres").optional().transform((v) => v || null),
  })
  .superRefine((v, ctx) => {
    if (v.tipo === "ajuste" ? v.quantidade < 0 : v.quantidade <= 0) {
      ctx.addIssue({ code: "custom", path: ["quantidade"], message: v.tipo === "ajuste" ? "O saldo contado não pode ser negativo" : "A quantidade deve ser maior que zero" });
    }
    if (v.quantidade > 99999) ctx.addIssue({ code: "custom", path: ["quantidade"], message: "Quantidade muito alta" });
  });

/** Variação do saldo gravada no movimento (null quando o ajuste não muda nada). */
export function variacao(tipo: TipoMovimento, digitado: number, saldoAtual: number): number | null {
  if (tipo === "entrada") return digitado;
  if (tipo === "saida") return -digitado;
  const d = Math.round((digitado - saldoAtual) * 100) / 100;
  return d === 0 ? null : d;
}
