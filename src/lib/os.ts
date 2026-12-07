import type { StatusAtendimento } from "@/lib/tipos";

export type StatusTarefa = "pendente" | "em_andamento" | "pausada" | "concluida";

export type Tarefa = {
  id: string;
  atendimento_id: string;
  orcamento_item_id: string | null;
  tipo: "servico" | "peca";
  descricao: string;
  quantidade: number;
  status: StatusTarefa;
  mecanico_id: string | null;
  posicao: number;
  tempo_estimado_min: number | null;
  segundos_trabalhados: number;
  concluida_em: string | null;
};

/** Apontamento aberto (cronômetro rodando). */
export type Apontamento = { tarefa_id: string; mecanico_id: string; inicio: string };

export type Evento = {
  id: string;
  tipo: "status" | "comentario" | "foto";
  texto: string | null;
  status: StatusAtendimento | null;
  foto_path: string | null;
  publico: boolean;
  autor_id: string | null;
  created_at: string;
};

export type FormaPagamento = "dinheiro" | "pix" | "debito" | "credito" | "boleto" | "outro";

export const NOMES_FORMA: Record<FormaPagamento, string> = {
  dinheiro: "Dinheiro",
  pix: "PIX",
  debito: "Cartão de débito",
  credito: "Cartão de crédito",
  boleto: "Boleto",
  outro: "Outro",
};

export type Pagamento = {
  id: string;
  forma: FormaPagamento;
  valor: number;
  parcelas: number;
  observacao: string | null;
  recebido_em: string;
};

export const NOMES_STATUS_TAREFA: Record<StatusTarefa, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  pausada: "Pausada",
  concluida: "Concluída",
};

/** Colunas do quadro do pátio, na ordem do fluxo. */
export const COLUNAS_PATIO: StatusAtendimento[] = [
  "recebido", "em_diagnostico", "aguardando_aprovacao", "aguardando_pecas",
  "em_execucao", "controle_qualidade", "pronto",
];

/** Status entre os quais o mecânico pode mover o carro. */
export const STATUS_MECANICO: StatusAtendimento[] = ["aguardando_pecas", "em_execucao", "controle_qualidade"];

/** Destinos possíveis no seletor de status, conforme o papel. */
export function destinosStatus(atual: StatusAtendimento, editor: boolean): StatusAtendimento[] {
  if (atual === "entregue") return [];
  if (editor) return [...COLUNAS_PATIO, "cancelado"].filter((s) => s !== atual) as StatusAtendimento[];
  if (!STATUS_MECANICO.includes(atual)) return [];
  return STATUS_MECANICO.filter((s) => s !== atual);
}

/** Segundos trabalhados até agora, somando o cronômetro aberto. */
export function segundosAtuais(tarefa: Pick<Tarefa, "id" | "segundos_trabalhados">, abertos: Apontamento[], agora = Date.now()) {
  const extra = abertos
    .filter((a) => a.tarefa_id === tarefa.id)
    .reduce((s, a) => s + Math.max(0, Math.floor((agora - new Date(a.inicio).getTime()) / 1000)), 0);
  return tarefa.segundos_trabalhados + extra;
}

/** 0 → "0min", 125 → "2min", 3725 → "1h02", 7200 → "2h00". */
export function duracao(segundos: number) {
  const min = Math.floor(Math.max(0, segundos) / 60);
  if (min < 60) return `${min}min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
}

/** Cronômetro "hh:mm:ss" para a tarefa em andamento. */
export function relogio(segundos: number) {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return [h, m, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}

export function progressoTarefas(tarefas: Pick<Tarefa, "status">[]) {
  const concluidas = tarefas.filter((t) => t.status === "concluida").length;
  return { concluidas, total: tarefas.length, pct: tarefas.length ? Math.round((concluidas / tarefas.length) * 100) : 0 };
}

/** Previsão vencida (e o carro ainda não está pronto/entregue). */
export function atrasado(previsao: string | null, status: StatusAtendimento, agora = Date.now()) {
  if (!previsao || ["pronto", "entregue", "cancelado"].includes(status)) return false;
  return new Date(previsao).getTime() < agora;
}

/** Quanto tempo um carro pode ficar em cada etapa antes de o pátio destacar (em horas). */
export const LIMITE_ETAPA_HORAS: Partial<Record<StatusAtendimento, number>> = {
  recebido: 2,
  em_diagnostico: 24,
  aguardando_aprovacao: 24,
  aguardando_pecas: 72,
  em_execucao: 48,
  controle_qualidade: 4,
  pronto: 24,
};

/** "há 15 min", "há 3 h", "há 2 dias" e se passou do limite da etapa. */
export function tempoNaEtapa(desde: string | null, status: StatusAtendimento, agora = Date.now()) {
  if (!desde) return null;
  const min = Math.max(0, Math.floor((agora - new Date(desde).getTime()) / 60000));
  const texto = min < 60 ? `há ${min} min` : min < 60 * 24 ? `há ${Math.floor(min / 60)} h` : `há ${Math.floor(min / 1440)} ${Math.floor(min / 1440) === 1 ? "dia" : "dias"}`;
  const limite = LIMITE_ETAPA_HORAS[status];
  return { texto, parado: limite !== undefined && min >= limite * 60 };
}

/** Etapas mostradas ao cliente na página de acompanhamento. */
export const ETAPAS_CLIENTE: { rotulo: string; status: StatusAtendimento[] }[] = [
  { rotulo: "Recebido", status: ["recebido"] },
  { rotulo: "Orçamento", status: ["em_diagnostico", "aguardando_aprovacao"] },
  { rotulo: "Em serviço", status: ["aguardando_pecas", "em_execucao"] },
  { rotulo: "Revisão final", status: ["controle_qualidade"] },
  { rotulo: "Pronto para retirada", status: ["pronto"] },
  { rotulo: "Entregue", status: ["entregue"] },
];

/** Nome de cada situação na linguagem do cliente, coerente com as etapas acima. */
export const NOME_STATUS_CLIENTE: Record<StatusAtendimento, string> = {
  recebido: "Recebido",
  em_diagnostico: "Orçamento · avaliando o veículo",
  aguardando_aprovacao: "Orçamento · aguardando sua aprovação",
  aguardando_pecas: "Em serviço · aguardando peças",
  em_execucao: "Em serviço",
  controle_qualidade: "Revisão final",
  pronto: "Pronto para retirada",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export function etapaCliente(status: StatusAtendimento) {
  return ETAPAS_CLIENTE.findIndex((e) => e.status.includes(status));
}

/** Converte "2026-12-05T14:30" (horário de Brasília, input datetime-local) em ISO UTC. */
export function localParaIso(valor: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const d = new Date(`${valor}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO → valor para input datetime-local, no horário de Brasília. */
export function isoParaLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() - 3 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
