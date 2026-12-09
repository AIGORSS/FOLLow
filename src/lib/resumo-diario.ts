/**
 * Resumo do dia que vai por e-mail aos administradores às 7h (rota /api/rotina/resumo-diario).
 * Aqui só a montagem do texto; os números vêm de resumo-diario-dados.ts.
 */
import { moeda } from "@/lib/orcamento";
import { formatarPlaca } from "@/lib/validacao";

export type CarroResumo = { numero: number; placa: string; veiculo: string | null; detalhe: string };

export type ResumoDiario = {
  oficina: string;
  /** Dia do resumo, "AAAA-MM-DD" (Brasília). */
  dia: string;
  atrasados: CarroResumo[];
  orcamentosParados: CarroResumo[];
  prontosAguardando: CarroResumo[];
  agendaHoje: { hora: string; nome: string; servico: string }[];
  faltasOntem: number;
  lembretesAmanha: number;
  pecasPedir: number;
  faltamParaOs: number;
  contas: { quantidade: number; valor: number };
  posVenda: { pesquisa: number; revisao: number; garantia: number; pendencia: number };
  excecoes: string[];
  recebidoOntem: number;
};

const MAX_CARROS = 8;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function linhaCarro(c: CarroResumo) {
  const nome = [c.veiculo, formatarPlaca(c.placa)].filter(Boolean).join(" · ");
  return `• Nº ${c.numero} — ${nome}${c.detalhe ? ` (${c.detalhe})` : ""}`;
}

function blocoCarros(titulo: string, carros: CarroResumo[]) {
  if (!carros.length) return null;
  const extra = carros.length > MAX_CARROS ? [`• e mais ${carros.length - MAX_CARROS}`] : [];
  return [`${titulo} (${carros.length})`, ...carros.slice(0, MAX_CARROS).map(linhaCarro), ...extra].join("\n");
}

/** "2026-12-09" → "quarta-feira, 09/12". */
function diaPorExtenso(dia: string) {
  return new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "UTC" });
}

/** Há algo que peça ação hoje? (Sem nada, o e-mail não é enviado.) */
export function temPendencias(r: ResumoDiario) {
  const pv = r.posVenda;
  return r.atrasados.length + r.orcamentosParados.length + r.prontosAguardando.length + r.agendaHoje.length
    + r.faltasOntem + r.lembretesAmanha + r.pecasPedir + r.contas.quantidade
    + pv.pesquisa + pv.revisao + pv.garantia + pv.pendencia + r.excecoes.length > 0;
}

export function textoResumo(r: ResumoDiario, link: string): { assunto: string; texto: string } {
  const destaques = [
    r.atrasados.length && plural(r.atrasados.length, "atrasado", "atrasados"),
    r.orcamentosParados.length && plural(r.orcamentosParados.length, "orçamento parado", "orçamentos parados"),
    r.agendaHoje.length && plural(r.agendaHoje.length, "horário hoje", "horários hoje"),
  ].filter(Boolean);
  const assunto = `Resumo do dia · ${r.oficina}${destaques.length ? ` · ${destaques.join(", ")}` : ""}`;

  const agenda = r.agendaHoje.length
    ? [`Agenda de hoje (${r.agendaHoje.length})`, ...r.agendaHoje.map((a) => `• ${a.hora} — ${a.nome}: ${a.servico}`)].join("\n")
    : null;

  const lembrar = [
    r.lembretesAmanha && `• ${plural(r.lembretesAmanha, "cliente para lembrar", "clientes para lembrar")} do horário de amanhã`,
    r.faltasOntem && `• ${plural(r.faltasOntem, "cliente faltou", "clientes faltaram")} ontem: vale ligar e reagendar`,
    r.pecasPedir && `• ${plural(r.pecasPedir, "peça para pedir", "peças para pedir")} ao fornecedor${r.faltamParaOs ? ` (${r.faltamParaOs} para OS em aberto)` : ""}`,
    r.contas.quantidade && `• ${plural(r.contas.quantidade, "conta vencida ou vencendo hoje", "contas vencidas ou vencendo hoje")}: ${moeda(r.contas.valor)}`,
  ].filter(Boolean) as string[];

  const pv = r.posVenda;
  const posVenda = [
    pv.pesquisa && plural(pv.pesquisa, "avaliação a pedir", "avaliações a pedir"),
    pv.revisao && plural(pv.revisao, "revisão a lembrar", "revisões a lembrar"),
    pv.pendencia && plural(pv.pendencia, "serviço a lembrar", "serviços a lembrar"),
    pv.garantia && plural(pv.garantia, "garantia vencendo", "garantias vencendo"),
  ].filter(Boolean);

  const blocos = [
    `Bom dia! Este é o resumo da ${r.oficina} para ${diaPorExtenso(r.dia)}.`,
    blocoCarros("Carros atrasados", r.atrasados),
    blocoCarros("Orçamentos sem resposta há mais de 1 dia", r.orcamentosParados),
    blocoCarros("Prontos aguardando retirada", r.prontosAguardando),
    agenda,
    lembrar.length ? ["Para não esquecer", ...lembrar].join("\n") : null,
    posVenda.length ? `Pós-venda: ${posVenda.join(" · ")}` : null,
    r.excecoes.length ? ["Fora do padrão (últimas 24 h)", ...r.excecoes.map((e) => `• ${e}`)].join("\n") : null,
    `Recebido ontem: ${moeda(r.recebidoOntem)}`,
    `Abrir o painel: ${link}`,
    "Para não receber mais este resumo, desmarque a opção em Ajustes → Dados da oficina.",
  ].filter(Boolean);

  return { assunto, texto: blocos.join("\n\n") };
}
