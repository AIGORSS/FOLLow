import { formatarPlaca } from "@/lib/validacao";
import { somarDias } from "@/lib/agenda";

/** Janela de cada contato de pós-venda (em dias). */
export const JANELA = {
  pesquisaDias: 30, // pedir avaliação de entregas dos últimos 30 dias
  pesquisaDepois: 2, // a partir de 2 dias depois da entrega (o cliente já usou o carro)
  revisaoAntes: 15, // lembrar a revisão a partir de 15 dias antes
  revisaoDepois: 45, // e até 45 dias depois da data prevista
  garantiaAntes: 7, // avisar garantia que vence nos próximos 7 dias
  pendenciaDepois: 7, // lembrar o que o cliente deixou para depois, a partir de 7 dias da entrega
  pendenciaAte: 180, // e até 6 meses
};

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

/** "2026-12-04" → "04/12/2026". */
export const dataBR = (dia: string) => {
  const [a, m, d] = dia.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

/** Dias de `de` até `ate` (datas "AAAA-MM-DD"). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate.slice(0, 10)}T12:00:00Z`) - Date.parse(`${de.slice(0, 10)}T12:00:00Z`)) / 86400000);
}

/** Intervalos de datas usados nas consultas de pós-venda. */
export function janelas(hoje: string) {
  return {
    pesquisaDesde: somarDias(hoje, -JANELA.pesquisaDias),
    /** Entregas antes deste dia (00h de Brasília) já podem receber o pedido de avaliação. */
    pesquisaAntesDe: somarDias(hoje, 1 - JANELA.pesquisaDepois),
    revisaoDe: somarDias(hoje, -JANELA.revisaoDepois),
    revisaoAte: somarDias(hoje, JANELA.revisaoAntes),
    garantiaAte: somarDias(hoje, JANELA.garantiaAntes),
    pendenciaDe: somarDias(hoje, -JANELA.pendenciaAte),
    pendenciaAte: somarDias(hoje, -JANELA.pendenciaDepois),
  };
}

export type ResumoNps = { total: number; media: number; nps: number; promotores: number; neutros: number; detratores: number };

/** NPS: % de notas 9–10 menos % de notas 0–6. */
export function calcularNps(notas: number[]): ResumoNps {
  const total = notas.length;
  const promotores = notas.filter((n) => n >= 9).length;
  const detratores = notas.filter((n) => n <= 6).length;
  return {
    total,
    media: total ? Math.round((notas.reduce((s, n) => s + n, 0) / total) * 10) / 10 : 0,
    nps: total ? Math.round(((promotores - detratores) / total) * 100) : 0,
    promotores,
    neutros: total - promotores - detratores,
    detratores,
  };
}

type Base = { cliente: string; oficina: string; veiculo: string | null; placa: string };
const carro = (b: Base) => `${b.veiculo || "seu veículo"} (${formatarPlaca(b.placa)})`;

export function mensagemPesquisa(b: Base & { link: string }): string {
  return [
    `Olá, ${primeiroNome(b.cliente)}! Aqui é da ${b.oficina}.`,
    `Obrigado por confiar o ${carro(b)} a nós.`,
    "",
    "De 0 a 10, quanto você recomendaria a nossa oficina? Leva só alguns segundos:",
    b.link,
  ].join("\n");
}

export function mensagemRevisao(b: Base & { data: string | null; km: number | null; hoje: string; agenda?: string | null }): string {
  const quando = [
    b.data && (diasEntre(b.hoje, b.data) < 0 ? `prevista para ${dataBR(b.data)}` : `em ${dataBR(b.data)}`),
    b.km && `ou aos ${b.km.toLocaleString("pt-BR")} km`,
  ].filter(Boolean).join(" ");
  return [
    `Olá, ${primeiroNome(b.cliente)}! Aqui é da ${b.oficina}.`,
    `Está chegando a hora da revisão do ${carro(b)}${quando ? `: ${quando}, o que vier primeiro` : ""}.`,
    "",
    b.agenda
      ? `Quer que a gente reserve um horário para você? Se preferir, escolha o dia e a hora por aqui: ${b.agenda}`
      : "Quer que a gente reserve um horário para você?",
  ].join("\n");
}

/** E-mail do lembrete automático de revisão. */
export function emailRevisao(b: Base & { data: string | null; km: number | null; hoje: string; agenda?: string | null; telefone?: string | null }) {
  const assunto = `Hora da revisão do ${b.veiculo || "seu veículo"} · ${b.oficina}`;
  const texto = [
    mensagemRevisao(b),
    "",
    b.telefone ? `É só responder este e-mail ou chamar no WhatsApp/telefone ${b.telefone}.` : "É só responder este e-mail.",
    "",
    `${b.oficina}`,
  ].join("\n");
  return { assunto, texto };
}

export function mensagemGarantia(b: Base & { ate: string; hoje: string }): string {
  const dias = diasEntre(b.hoje, b.ate);
  const prazo = dias <= 0 ? "vence hoje" : dias === 1 ? "vence amanhã" : `vence em ${dias} dias (${dataBR(b.ate)})`;
  return [
    `Olá, ${primeiroNome(b.cliente)}! Aqui é da ${b.oficina}.`,
    `A garantia do serviço no ${carro(b)} ${prazo}.`,
    "",
    "Se notou qualquer coisa diferente, traga o carro para avaliarmos sem custo. Está tudo certo com ele?",
  ].join("\n");
}

/** Lista "a, b e c". */
export function listaTexto(itens: string[]): string {
  if (itens.length <= 1) return itens[0] ?? "";
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

export function mensagemPendencia(b: Base & { itens: string[] }): string {
  return [
    `Olá, ${primeiroNome(b.cliente)}! Aqui é da ${b.oficina}.`,
    `Na última visita do ${carro(b)}, você pediu para lembrarmos depois de: ${listaTexto(b.itens)}.`,
    "",
    "Quer que a gente agende um horário para fazer?",
  ].join("\n");
}

/** O veículo voltou à oficina depois desta entrega? Então a revisão já foi (ou será) tratada. */
export function voltouDepois(entregueEm: string, atendimentosDoVeiculo: string[]): boolean {
  return atendimentosDoVeiculo.some((criado) => criado > entregueEm);
}

/** Linha de detalhe do contato na lista de pós-venda. */
export function detalheContato(c: { tipo: "pesquisa" | "revisao" | "garantia" | "pendencia"; data: string; km: number | null; itens?: string[] }, hoje: string): string {
  if (c.tipo === "pendencia") return `Pediu para lembrar: ${listaTexto(c.itens ?? [])}`;
  if (c.tipo === "pesquisa") return `Entregue em ${new Date(c.data).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`;
  if (c.tipo === "garantia") return c.data === hoje ? "Garantia vence hoje" : `Garantia até ${dataBR(c.data)}`;
  return `Revisão ${c.data < hoje ? "era" : "prevista"} para ${dataBR(c.data)}${c.km ? ` ou ${c.km.toLocaleString("pt-BR")} km` : ""}`;
}
