import { z } from "zod";

export type StatusOrcamento = "rascunho" | "enviado" | "aprovado" | "aprovado_parcial" | "recusado" | "substituido";
export type TipoItem = "servico" | "peca";
export type Prioridade = "urgente" | "recomendado" | "pode_esperar";

export const NOMES_STATUS_ORCAMENTO: Record<StatusOrcamento, string> = {
  rascunho: "Rascunho",
  enviado: "Aguardando resposta",
  aprovado: "Aprovado",
  aprovado_parcial: "Aprovado em parte",
  recusado: "Recusado",
  substituido: "Substituído",
};

export const COR_STATUS_ORCAMENTO: Record<StatusOrcamento, "cinza" | "laranja" | "verde" | "vermelho"> = {
  rascunho: "cinza",
  enviado: "laranja",
  aprovado: "verde",
  aprovado_parcial: "verde",
  recusado: "vermelho",
  substituido: "cinza",
};

export const PRIORIDADES: { valor: Prioridade; rotulo: string; descricao: string }[] = [
  { valor: "urgente", rotulo: "Urgente", descricao: "Segurança ou risco de dano maior" },
  { valor: "recomendado", rotulo: "Recomendado", descricao: "Deve ser feito em breve" },
  { valor: "pode_esperar", rotulo: "Pode esperar", descricao: "Pode ficar para a próxima visita" },
];
export const NOMES_PRIORIDADE = Object.fromEntries(PRIORIDADES.map((p) => [p.valor, p.rotulo])) as Record<Prioridade, string>;

export type Cotacao = { fornecedor_id: string; preco: number; prazo_dias: number | null; escolhida: boolean };

export type ItemOrcamento = {
  tipo: TipoItem;
  descricao: string;
  servico_id: string | null;
  peca_id: string | null;
  quantidade: number;
  custo_unitario: number | null;
  preco_unitario: number;
  desconto: number;
  prioridade: Prioridade;
  fornecedor_id: string | null;
  prazo_dias: number | null;
  cotacoes: Cotacao[];
  /** Por que o serviço é necessário (vem do diagnóstico; o cliente vê). */
  justificativa?: string | null;
  /** Foto do achado, em <oficina>/servico/<atendimento>/. */
  foto_path?: string | null;
};

export type DadosOrcamento = {
  desconto: number;
  observacoes: string;
  validade: string | null;
  itens: ItemOrcamento[];
};

export type Orcamento = {
  id: string;
  atendimento_id: string;
  versao: number;
  complementar: boolean;
  status: StatusOrcamento;
  validade: string | null;
  desconto: number;
  observacoes: string | null;
  total_servicos: number;
  total_pecas: number;
  total: number;
  total_aprovado: number | null;
  token_publico: string;
  enviado_em: string | null;
  respondido_em: string | null;
  respondido_por: string | null;
  resposta_nome: string | null;
  resposta_ip: string | null;
  resposta_agente: string | null;
  motivo_recusa: string | null;
  created_at: string;
};

/** Arredonda para centavos evitando erros de ponto flutuante. */
export const centavos = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export const totalItem = (i: Pick<ItemOrcamento, "quantidade" | "preco_unitario" | "desconto">) =>
  centavos(i.quantidade * i.preco_unitario - i.desconto);

export function totaisOrcamento(itens: Pick<ItemOrcamento, "tipo" | "quantidade" | "preco_unitario" | "desconto">[], desconto: number) {
  let servicos = 0;
  let pecas = 0;
  for (const i of itens) {
    if (i.tipo === "servico") servicos += totalItem(i);
    else pecas += totalItem(i);
  }
  servicos = centavos(servicos);
  pecas = centavos(pecas);
  return { servicos, pecas, subtotal: centavos(servicos + pecas), desconto, total: centavos(servicos + pecas - desconto) };
}

/** Total dos itens selecionados, com o desconto geral aplicado proporcionalmente (igual ao banco). */
export function totalSelecionado(
  itens: Pick<ItemOrcamento, "quantidade" | "preco_unitario" | "desconto">[],
  selecionados: boolean[],
  desconto: number,
) {
  const subtotal = centavos(itens.reduce((s, i) => s + totalItem(i), 0));
  const escolhidos = centavos(itens.reduce((s, i, k) => s + (selecionados[k] ? totalItem(i) : 0), 0));
  if (escolhidos === 0) return 0;
  if (escolhidos === subtotal) return centavos(subtotal - desconto);
  return centavos(escolhidos - (desconto * escolhidos) / subtotal);
}

export const precoComMargem = (custo: number, margemPct: number) => centavos(custo * (1 + margemPct / 100));

const formatoBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const moeda = (v: number | null | undefined) => formatoBRL.format(v ?? 0);

/** Número em formato brasileiro para exibir em campos ("1.234,5" → "1234,50" não; mantém 2 casas). */
export const numeroParaTexto = (v: number | null | undefined, casas = 2) =>
  v == null ? "" : v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: false });

/** Lê "1.234,56", "1234,56", "1234.56" ou "R$ 10" → número. Vazio/inválido → null. */
export function lerDecimal(texto: string | null | undefined): number | null {
  if (texto == null) return null;
  let t = texto.replace(/[R$\s]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

const dinheiro = z.number().finite().min(0).max(9_999_999);

export const esquemaDadosOrcamento = z
  .object({
    desconto: dinheiro,
    observacoes: z.string().max(4000),
    validade: z.iso.date().nullable(),
    itens: z
      .array(
        z.object({
          tipo: z.enum(["servico", "peca"]),
          descricao: z.string().trim().min(1, "Descreva todos os itens").max(300),
          servico_id: z.uuid().nullable(),
          peca_id: z.uuid().nullable(),
          quantidade: z.number().finite().gt(0, "Quantidade deve ser maior que zero").max(100_000),
          custo_unitario: dinheiro.nullable(),
          preco_unitario: dinheiro,
          desconto: dinheiro,
          prioridade: z.enum(["urgente", "recomendado", "pode_esperar"]),
          fornecedor_id: z.uuid().nullable(),
          prazo_dias: z.number().int().min(0).max(365).nullable(),
          justificativa: z.string().trim().max(500, "Justificativa muito longa (máximo de 500 caracteres)").nullable().optional(),
          foto_path: z.string().max(300).nullable().optional(),
          cotacoes: z
            .array(
              z.object({
                fornecedor_id: z.uuid(),
                preco: dinheiro,
                prazo_dias: z.number().int().min(0).max(365).nullable(),
                escolhida: z.boolean(),
              }),
            )
            .max(20),
        }),
      )
      .max(200),
  })
  .superRefine((d, ctx) => {
    d.itens.forEach((i, k) => {
      if (i.desconto > centavos(i.quantidade * i.preco_unitario))
        ctx.addIssue({ code: "custom", path: ["itens", k], message: `Desconto maior que o valor do item "${i.descricao}"` });
    });
    if (d.desconto > totaisOrcamento(d.itens, 0).subtotal)
      ctx.addIssue({ code: "custom", path: ["desconto"], message: "O desconto é maior que o valor do orçamento" });
  });

/** Mensagem de WhatsApp pedindo cotação a um fornecedor. */
export function mensagemCotacao(item: Pick<ItemOrcamento, "descricao" | "quantidade">, veiculo: string, oficina: string) {
  const qtd = Number.isInteger(item.quantidade) ? item.quantidade : numeroParaTexto(item.quantidade);
  return `Olá! Aqui é da ${oficina}. Poderia me passar preço e prazo de: ${qtd}× ${item.descricao}` +
    (veiculo ? ` (veículo: ${veiculo})` : "") + "? Obrigado!";
}
