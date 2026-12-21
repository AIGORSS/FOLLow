/**
 * Resumo de hoje para o dono olhar no celular, de fora da oficina (topo do Painel no celular).
 * Aqui só as contas e o texto para compartilhar; os números vêm do Painel.
 */
import { moeda } from "@/lib/orcamento";

export type ResumoDono = {
  oficina: string;
  /** "AAAA-MM-DD" (Brasília). */
  dia: string;
  recebidoHoje: number;
  recebidoOntem: number;
  recebidoMes: number;
  meta: number | null;
  entraram: number;
  aprovados: { quantidade: number; valor: number };
  entregues: number;
  patio: { total: number; atrasados: number; prontos: number };
  pendencias: number;
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Comparação com ontem: "+30%", "−12%", "igual", ou null quando ontem foi zero e hoje também. */
export function variacao(hoje: number, ontem: number): { texto: string; tom: "sobe" | "desce" | "igual" } | null {
  if (ontem <= 0) return hoje > 0 ? { texto: "ontem: nada", tom: "sobe" } : null;
  const pct = Math.round(((hoje - ontem) / ontem) * 100);
  if (pct === 0) return { texto: "igual a ontem", tom: "igual" };
  return pct > 0 ? { texto: `+${pct}% que ontem`, tom: "sobe" } : { texto: `−${Math.abs(pct)}% que ontem`, tom: "desce" };
}

/** Parte da meta já recebida, em % (0–999). */
export const pctMeta = (recebido: number, meta: number | null) =>
  meta && meta > 0 ? Math.min(999, Math.round((recebido / meta) * 100)) : null;

/** "2026-12-21" → "segunda, 21/12". */
export function diaCurtoExtenso(dia: string) {
  return new Date(`${dia}T12:00:00Z`)
    .toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" })
    .replace("-feira", "");
}

/** Texto para mandar no WhatsApp (sócio, gerente) — sem nome de cliente nem placa. */
export function textoResumoDono(r: ResumoDono): string {
  const pct = pctMeta(r.recebidoMes, r.meta);
  const movimento = [
    plural(r.entraram, "carro entrou", "carros entraram"),
    `${plural(r.aprovados.quantidade, "orçamento aprovado", "orçamentos aprovados")}${r.aprovados.valor > 0 ? ` (${moeda(r.aprovados.valor)})` : ""}`,
    plural(r.entregues, "entregue", "entregues"),
  ];
  return [
    `*Resumo de hoje · ${r.oficina}*`,
    diaCurtoExtenso(r.dia),
    "",
    `Recebido hoje: ${moeda(r.recebidoHoje)} (ontem: ${moeda(r.recebidoOntem)})`,
    `No mês: ${moeda(r.recebidoMes)}${r.meta ? ` de ${moeda(r.meta)} (${pct}%)` : ""}`,
    `Hoje: ${movimento.join(" · ")}`,
    `Pátio: ${plural(r.patio.total, "carro", "carros")}, ${plural(r.patio.atrasados, "atrasado", "atrasados")}, ${plural(r.patio.prontos, "pronto", "prontos")} para retirada`,
    r.pendencias > 0 ? `${plural(r.pendencias, "item pede", "itens pedem")} ação no painel` : "Nada pendente no painel",
  ].join("\n");
}
