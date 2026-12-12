import { z } from "zod";
import { lerDecimal } from "@/lib/orcamento";
import type { FormaPagamento } from "@/lib/os";

export type CategoriaDespesa = "pecas" | "aluguel" | "salarios" | "comissoes" | "impostos" | "contas" | "ferramentas" | "outros";

export const NOMES_CATEGORIA: Record<CategoriaDespesa, string> = {
  pecas: "Peças e fornecedores",
  aluguel: "Aluguel",
  salarios: "Salários",
  comissoes: "Comissões",
  impostos: "Impostos e taxas",
  contas: "Água, luz, internet",
  ferramentas: "Ferramentas e equipamentos",
  outros: "Outros",
};

export type Despesa = {
  id: string; descricao: string; categoria: CategoriaDespesa; valor: number; vencimento: string;
  pago_em: string | null; forma: FormaPagamento | null; observacao: string | null;
  fornecedores?: { nome: string } | null;
};

export type SituacaoDespesa = "paga" | "vencida" | "hoje" | "a_vencer";

export function situacaoDespesa(d: Pick<Despesa, "pago_em" | "vencimento">, hoje: string): SituacaoDespesa {
  if (d.pago_em) return "paga";
  if (d.vencimento < hoje) return "vencida";
  return d.vencimento === hoje ? "hoje" : "a_vencer";
}

const centavos = (v: number) => Math.round(v * 100) / 100;

/** Mesmo dia `n` meses depois (no último dia do mês quando ele não existe: 31/01 → 28/02). */
export function somarMeses(dia: string, n: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

export type DiaCaixa = { dia: string; entradas: number; saidas: number; saldo: number; acumulado: number };

/** Fluxo de caixa dia a dia (só os dias com movimento) e os totais do período. */
export function fluxoDeCaixa(entradas: { dia: string; valor: number }[], saidas: { dia: string; valor: number }[]) {
  const mapa = new Map<string, { entradas: number; saidas: number }>();
  for (const e of entradas) {
    const x = mapa.get(e.dia) ?? { entradas: 0, saidas: 0 };
    x.entradas += Number(e.valor);
    mapa.set(e.dia, x);
  }
  for (const s of saidas) {
    const x = mapa.get(s.dia) ?? { entradas: 0, saidas: 0 };
    x.saidas += Number(s.valor);
    mapa.set(s.dia, x);
  }
  let acumulado = 0;
  const dias: DiaCaixa[] = [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dia, v]) => {
      const saldo = centavos(v.entradas - v.saidas);
      acumulado = centavos(acumulado + saldo);
      return { dia, entradas: centavos(v.entradas), saidas: centavos(v.saidas), saldo, acumulado };
    });
  const totalEntradas = centavos(dias.reduce((s, d) => s + d.entradas, 0));
  const totalSaidas = centavos(dias.reduce((s, d) => s + d.saidas, 0));
  return { dias, entradas: totalEntradas, saidas: totalSaidas, resultado: centavos(totalEntradas - totalSaidas) };
}

/**
 * Todos os dias do período (para o gráfico), com zero nos dias sem movimento
 * e o saldo acumulado repetido do último dia com movimento.
 */
export function caixaDiaADia(dias: string[], movimentos: DiaCaixa[]) {
  const mapa = new Map(movimentos.map((d) => [d.dia, d]));
  const serie: { dia: string; entradas: number; saidas: number; acumulado: number }[] = [];
  for (const dia of dias) {
    const d = mapa.get(dia);
    const anterior = serie.length ? serie[serie.length - 1].acumulado : 0;
    serie.push({ dia, entradas: d?.entradas ?? 0, saidas: d?.saidas ?? 0, acumulado: d ? d.acumulado : anterior });
  }
  return serie;
}

/** Saldo de um atendimento: orçamentos aprovados menos o que já foi pago. */
export function saldoAtendimento(orcamentos: { status: string; total_aprovado: number | null }[], pagamentos: { valor: number }[]): number {
  const aprovado = orcamentos
    .filter((o) => o.status === "aprovado" || o.status === "aprovado_parcial")
    .reduce((s, o) => s + Number(o.total_aprovado ?? 0), 0);
  return centavos(aprovado - pagamentos.reduce((s, p) => s + Number(p.valor), 0));
}

// ---------------------------------------------------------------------------
// Situação financeira do atendimento (igual à função situacao_financeira do banco)
// ---------------------------------------------------------------------------
export type SituacaoFinanceira = "sem_valor" | "em_aberto" | "parcial" | "quitado" | "credito_autorizado";

export const NOMES_SITUACAO_FINANCEIRA: Record<SituacaoFinanceira, string> = {
  sem_valor: "Sem valor a cobrar",
  em_aberto: "Em aberto",
  parcial: "Pago em parte",
  quitado: "Quitado",
  credito_autorizado: "Crédito autorizado",
};

export const COR_SITUACAO_FINANCEIRA: Record<SituacaoFinanceira, "cinza" | "laranja" | "verde" | "vermelho"> = {
  sem_valor: "cinza",
  em_aberto: "vermelho",
  parcial: "laranja",
  quitado: "verde",
  credito_autorizado: "laranja",
};

export function situacaoFinanceira(aprovado: number, pago: number, creditoAutorizado: boolean): SituacaoFinanceira {
  if (aprovado === 0 && pago === 0) return "sem_valor";
  if (centavos(aprovado - pago) <= 0) return "quitado";
  if (creditoAutorizado) return "credito_autorizado";
  return pago > 0 ? "parcial" : "em_aberto";
}

/** Situação financeira que permite encerrar a OS depois da entrega. */
export const financeiroRegularizado = (s: SituacaoFinanceira) => s === "quitado" || s === "sem_valor" || s === "credito_autorizado";

/** Soma por categoria, da maior para a menor. */
export function porCategoria(despesas: Pick<Despesa, "categoria" | "valor">[]) {
  const mapa = new Map<CategoriaDespesa, number>();
  for (const d of despesas) mapa.set(d.categoria, (mapa.get(d.categoria) ?? 0) + Number(d.valor));
  return [...mapa.entries()].map(([categoria, valor]) => ({ categoria, valor: centavos(valor) })).sort((a, b) => b.valor - a.valor);
}

// ---------------------------------------------------------------------------
// Valor por extenso (para o recibo)
// ---------------------------------------------------------------------------
const UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const partes: string[] = [];
  if (c) partes.push(CENTENAS[c]);
  if (r) partes.push(r < 20 ? UNIDADES[r] : [DEZENAS[Math.floor(r / 10)], r % 10 ? UNIDADES[r % 10] : ""].filter(Boolean).join(" e "));
  return partes.join(" e ");
}

function inteiroPorExtenso(n: number): string {
  if (n === 0) return "zero";
  const grupos: { valor: number; sing: string; plur: string }[] = [
    { valor: Math.floor(n / 1_000_000_000) % 1000, sing: "bilhão", plur: "bilhões" },
    { valor: Math.floor(n / 1_000_000) % 1000, sing: "milhão", plur: "milhões" },
    { valor: Math.floor(n / 1000) % 1000, sing: "mil", plur: "mil" },
    { valor: n % 1000, sing: "", plur: "" },
  ];
  const partes = grupos
    .filter((g) => g.valor > 0)
    .map((g) => {
      if (g.sing === "mil" && g.valor === 1) return "mil";
      const nome = g.valor === 1 ? g.sing : g.plur;
      return [ate999(g.valor), nome].filter(Boolean).join(" ");
    });
  // "e" antes do último grupo quando ele é < 100 ou uma centena redonda (ex.: "mil e cem", "dois mil e cinquenta").
  const ultimo = grupos.filter((g) => g.valor > 0).at(-1)!.valor;
  if (partes.length > 1 && (ultimo < 100 || ultimo % 100 === 0)) {
    return `${partes.slice(0, -1).join(" ")} e ${partes[partes.length - 1]}`;
  }
  return partes.join(" ");
}

/** 1234.5 → "mil duzentos e trinta e quatro reais e cinquenta centavos". */
export function valorPorExtenso(valor: number): string {
  const total = Math.round(Math.abs(valor) * 100);
  const reais = Math.floor(total / 100);
  const cent = total % 100;
  const partes: string[] = [];
  if (reais > 0) {
    const redondo = reais >= 1_000_000 && reais % 1_000_000 === 0;
    partes.push(`${inteiroPorExtenso(reais)}${redondo ? " de" : ""} ${reais === 1 ? "real" : "reais"}`);
  }
  if (cent > 0) partes.push(`${inteiroPorExtenso(cent)} ${cent === 1 ? "centavo" : "centavos"}`);
  return partes.length ? partes.join(" e ") : "zero real";
}

// ---------------------------------------------------------------------------
// Formulário de despesa
// ---------------------------------------------------------------------------
const FORMAS = ["dinheiro", "pix", "debito", "credito", "boleto", "outro"] as const;
const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");

export const esquemaDespesa = z
  .object({
    descricao: z.string().trim().min(1, "Descreva a despesa").max(200, "Até 200 caracteres"),
    categoria: z.enum(Object.keys(NOMES_CATEGORIA) as [CategoriaDespesa, ...CategoriaDespesa[]]),
    valor: z.string().transform((v, ctx) => {
      const n = lerDecimal(v);
      if (n == null || n <= 0) {
        ctx.addIssue({ code: "custom", message: "Informe um valor maior que zero" });
        return z.NEVER;
      }
      if (n > 9_999_999) {
        ctx.addIssue({ code: "custom", message: "Valor muito alto" });
        return z.NEVER;
      }
      return centavos(n);
    }),
    vencimento: data,
    paga: z.string().optional().transform((v) => v === "on"),
    forma: z.union([z.enum(FORMAS), z.literal("")]).optional().transform((v) => v || null),
    fornecedor_id: z.union([z.uuid(), z.literal("")]).optional().transform((v) => v || null),
    observacao: z.string().trim().max(300, "Até 300 caracteres").optional().transform((v) => v || null),
    repetir: z.string().optional().transform((v, ctx) => {
      const n = v ? Number(v) : 1;
      if (!Number.isInteger(n) || n < 1 || n > 12) {
        ctx.addIssue({ code: "custom", message: "De 1 a 12 meses" });
        return z.NEVER;
      }
      return n;
    }),
  });

export type DadosDespesa = z.infer<typeof esquemaDespesa>;

/** Linhas a gravar: uma por mês quando a despesa se repete; só a primeira já paga. */
export function linhasDespesa(d: DadosDespesa, hoje: string) {
  return Array.from({ length: d.repetir }, (_, i) => ({
    descricao: d.repetir > 1 ? `${d.descricao} (${i + 1}/${d.repetir})` : d.descricao,
    categoria: d.categoria,
    valor: d.valor,
    vencimento: somarMeses(d.vencimento, i),
    pago_em: i === 0 && d.paga ? hoje : null,
    forma: i === 0 && d.paga ? d.forma ?? "dinheiro" : null,
    fornecedor_id: d.fornecedor_id,
    observacao: d.observacao,
  }));
}
