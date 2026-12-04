import type { StatusAtendimento } from "@/lib/tipos";

/** Status que podem gerar aviso ao cliente (configurável em Ajustes → Oficina). */
export const STATUS_NOTIFICAVEIS: { status: StatusAtendimento; descricao: string }[] = [
  { status: "em_diagnostico", descricao: "Começamos o diagnóstico" },
  { status: "aguardando_pecas", descricao: "Aguardando a chegada das peças" },
  { status: "em_execucao", descricao: "Serviço iniciado" },
  { status: "controle_qualidade", descricao: "Revisão final" },
  { status: "pronto", descricao: "Pronto para retirada" },
  { status: "entregue", descricao: "Agradecimento e garantia" },
  { status: "cancelado", descricao: "Atendimento cancelado" },
];

export const STATUS_PADRAO_NOTIFICACAO: StatusAtendimento[] = ["em_execucao", "pronto", "entregue"];

export type DadosAviso = {
  status: StatusAtendimento;
  cliente: string;
  veiculo: string;
  placa: string;
  oficina: string;
  oficinaTelefone?: string | null;
  link: string;
  previsao?: string | null; // ISO
  garantiaAte?: string | null; // AAAA-MM-DD
};

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] || nome;

const dataCurta = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

const dataSimples = (aaaaMmDd: string) => aaaaMmDd.split("-").reverse().join("/");

/** Frase principal do aviso, conforme o novo status. */
function frase(d: DadosAviso): string {
  const carro = [d.veiculo, d.placa].filter(Boolean).join(" · ");
  switch (d.status) {
    case "em_diagnostico":
      return `Começamos o diagnóstico do seu ${carro}. Em breve enviamos o orçamento.`;
    case "aguardando_pecas":
      return `O serviço do seu ${carro} está aguardando a chegada das peças. Avisamos assim que chegarem.`;
    case "em_execucao":
      return `O serviço do seu ${carro} foi iniciado.${d.previsao ? ` Previsão de entrega: ${dataCurta(d.previsao)}.` : ""}`;
    case "controle_qualidade":
      return `O serviço do seu ${carro} está na revisão final.`;
    case "pronto":
      return `Seu ${carro} está pronto para retirada!`;
    case "entregue":
      return `Obrigado por confiar na ${d.oficina}! Seu ${carro} foi entregue.${d.garantiaAte ? ` A garantia do serviço vale até ${dataSimples(d.garantiaAte)}.` : ""}`;
    case "cancelado":
      return `O atendimento do seu ${carro} foi cancelado. Qualquer dúvida, fale com a gente.`;
    default:
      return `Atualização do seu ${carro}.`;
  }
}

/** Texto do aviso (WhatsApp e corpo do e-mail). */
export function mensagemAviso(d: DadosAviso): string {
  const linhas = [`Olá, ${primeiroNome(d.cliente)}!`, frase(d)];
  if (d.status !== "entregue" && d.status !== "cancelado") linhas.push(`Acompanhe por aqui: ${d.link}`);
  linhas.push(`${d.oficina}${d.oficinaTelefone ? ` · ${d.oficinaTelefone}` : ""}`);
  return linhas.join("\n\n");
}

export function assuntoAviso(d: Pick<DadosAviso, "status" | "veiculo" | "placa" | "oficina">): string {
  const carro = d.placa || d.veiculo;
  const titulo: Partial<Record<StatusAtendimento, string>> = {
    pronto: "está pronto para retirada",
    em_execucao: "serviço iniciado",
    entregue: "obrigado pela preferência",
    aguardando_pecas: "aguardando peças",
    controle_qualidade: "revisão final",
    em_diagnostico: "diagnóstico iniciado",
    cancelado: "atendimento cancelado",
  };
  return `${d.oficina}: ${carro} — ${titulo[d.status] ?? "atualização"}`;
}

/** Link do WhatsApp com a mensagem já preenchida. */
export function linkWhatsAppMensagem(base: string, texto: string): string {
  return `${base}?text=${encodeURIComponent(texto)}`;
}

/** Escapa texto para HTML de e-mail e converte quebras de linha e links. */
export function htmlAviso(texto: string): string {
  const esc = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const comLinks = esc.replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`);
  const paragrafos = comLinks.split("\n\n").map((p) => `<p style="margin:0 0 16px">${p.replace(/\n/g, "<br>")}</p>`).join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#0f172a;max-width:560px">${paragrafos}</div>`;
}
