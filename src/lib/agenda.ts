import { z } from "zod";
import { normalizarPlaca, somenteDigitos, validarPlaca } from "@/lib/validacao";

export type StatusAgendamento = "agendado" | "confirmado" | "chegou" | "faltou" | "cancelado";

export const NOMES_STATUS_AGENDAMENTO: Record<StatusAgendamento, string> = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  chegou: "Chegou",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

/** Agendamentos que ainda ocupam horário. */
export const STATUS_ATIVOS: StatusAgendamento[] = ["agendado", "confirmado"];

export type Agendamento = {
  id: string;
  nome: string;
  telefone: string | null;
  placa: string | null;
  veiculo_descricao: string | null;
  servico: string;
  observacoes: string | null;
  inicio: string;
  duracao_min: number;
  mecanico_id: string | null;
  status: StatusAgendamento;
  atendimento_id: string | null;
  cliente_id: string | null;
  veiculo_id: string | null;
  token_publico: string;
  confirmado_pelo_cliente: boolean;
  lembrete_enviado_em: string | null;
};

export const SELECAO_AGENDAMENTO =
  "id, nome, telefone, placa, veiculo_descricao, servico, observacoes, inicio, duracao_min, mecanico_id, status, atendimento_id, cliente_id, veiculo_id, token_publico, confirmado_pelo_cliente, lembrete_enviado_em, veiculos(placa, marca, modelo)";

const FUSO_MS = 3 * 3600 * 1000; // Brasília (UTC-3, sem horário de verão)

/** "2026-12-05" do horário de Brasília para um instante. */
export const diaDe = (iso: string | Date) => new Date(new Date(iso).getTime() - FUSO_MS).toISOString().slice(0, 10);

/** "14:30" no horário de Brasília. */
export const horaDe = (iso: string) => new Date(new Date(iso).getTime() - FUSO_MS).toISOString().slice(11, 16);

export function somarDias(dia: string, n: number) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Segunda a domingo da semana que contém o dia. */
export function semanaDe(dia: string): string[] {
  const d = new Date(`${dia}T12:00:00Z`);
  const desdeSegunda = (d.getUTCDay() + 6) % 7;
  const segunda = somarDias(dia, -desdeSegunda);
  return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
}

/** Limites UTC de um dia de Brasília, para consultar o banco. */
export function limitesDoDia(dia: string) {
  return { de: new Date(`${dia}T00:00:00-03:00`).toISOString(), ate: new Date(`${somarDias(dia, 1)}T00:00:00-03:00`).toISOString() };
}

export const nomeDia = (dia: string, opcoes: Intl.DateTimeFormatOptions = { weekday: "short" }) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR", { ...opcoes, timeZone: "UTC" }).replace(".", "");

export function diaPorExtenso(dia: string, hoje: string) {
  if (dia === hoje) return "Hoje";
  if (dia === somarDias(hoje, 1)) return "Amanhã";
  if (dia === somarDias(hoje, -1)) return "Ontem";
  return nomeDia(dia, { weekday: "long", day: "2-digit", month: "long" });
}

/**
 * Agendamentos que se sobrepõem no mesmo mecânico (ou, sem mecânico definido, não se marca conflito).
 * Devolve o conjunto de ids em conflito.
 */
export function conflitos(ags: Pick<Agendamento, "id" | "inicio" | "duracao_min" | "mecanico_id" | "status">[]): Set<string> {
  const ativos = ags.filter((a) => STATUS_ATIVOS.includes(a.status) && a.mecanico_id);
  const r = new Set<string>();
  for (let i = 0; i < ativos.length; i++) {
    for (let j = i + 1; j < ativos.length; j++) {
      const a = ativos[i], b = ativos[j];
      if (a.mecanico_id !== b.mecanico_id) continue;
      const ai = Date.parse(a.inicio), af = ai + a.duracao_min * 60000;
      const bi = Date.parse(b.inicio), bf = bi + b.duracao_min * 60000;
      if (ai < bf && bi < af) { r.add(a.id); r.add(b.id); }
    }
  }
  return r;
}

/** Precisa de lembrete: ativo, ainda não lembrado e marcado para amanhã (ou hoje mais tarde). */
export function precisaLembrete(a: Pick<Agendamento, "status" | "lembrete_enviado_em" | "inicio" | "telefone">, agora = new Date()) {
  if (!STATUS_ATIVOS.includes(a.status) || a.lembrete_enviado_em || !a.telefone) return false;
  const falta = Date.parse(a.inicio) - agora.getTime();
  return falta > 0 && diaDe(a.inicio) <= somarDias(diaDe(agora), 1);
}

/** Tolerância antes de considerar que o cliente não veio ao horário (minutos). */
export const TOLERANCIA_ATRASO_MIN = 60;

/**
 * Horário de hoje que já passou da tolerância e o carro não chegou: o balcão liga ou reagenda.
 * (Dos dias anteriores, o banco marca "faltou" sozinho de madrugada.)
 */
export function naoChegou(a: Pick<Agendamento, "status" | "inicio"> & { atendimento_id: string | null }, agora = new Date()) {
  if (!STATUS_ATIVOS.includes(a.status) || a.atendimento_id) return false;
  return Date.parse(a.inicio) + TOLERANCIA_ATRASO_MIN * 60_000 < agora.getTime() && diaDe(a.inicio) === diaDe(agora);
}

const dataHoraTexto = (iso: string) =>
  `${nomeDia(diaDe(iso), { weekday: "long", day: "2-digit", month: "2-digit" })} às ${horaDe(iso)}`;

export function mensagemAgendamento(
  a: Pick<Agendamento, "nome" | "inicio" | "servico" | "placa">,
  oficina: string,
  link: string,
  tipo: "confirmacao" | "lembrete",
) {
  const primeiro = a.nome.trim().split(/\s+/)[0];
  const carro = a.placa ? ` (${a.placa})` : "";
  const quando = dataHoraTexto(a.inicio);
  return tipo === "lembrete"
    ? `Olá, ${primeiro}! Passando para lembrar do seu horário na ${oficina}: ${quando}${carro} — ${a.servico}.\nConfirme ou desmarque por aqui: ${link}`
    : `Olá, ${primeiro}! Seu horário na ${oficina} ficou marcado para ${quando}${carro} — ${a.servico}.\nPor favor, confirme por aqui: ${link}`;
}

const opcional = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

export const esquemaAgendamento = z.object({
  nome: z.string().trim().min(1, "Informe o nome").max(120),
  telefone: z.string().optional().transform((v) => (v ? somenteDigitos(v) : "")).pipe(
    z.string().refine((v) => v === "" || (v.length >= 10 && v.length <= 13), "Telefone inválido"),
  ).transform((v) => v || null),
  placa: z.string().optional().transform((v) => (v ? normalizarPlaca(v) : "")).pipe(
    z.string().refine((v) => v === "" || validarPlaca(v), "Placa inválida"),
  ).transform((v) => v || null),
  veiculo_descricao: opcional(120),
  servico: z.string().trim().min(1, "Informe o serviço").max(300),
  observacoes: opcional(1000),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data"),
  hora: z.string().regex(/^\d{2}:\d{2}$/, "Escolha o horário"),
  duracao_min: z.coerce.number().int().min(15, "Mínimo 15 min").max(720, "Máximo 12 h"),
  mecanico_id: z.string().optional().transform((v) => v || null).pipe(z.uuid().nullable()),
  cliente_id: z.string().optional().transform((v) => v || null).pipe(z.uuid().nullable()),
  veiculo_id: z.string().optional().transform((v) => v || null).pipe(z.uuid().nullable()),
}).transform(({ data, hora, ...r }) => ({ ...r, inicio: new Date(`${data}T${hora}:00-03:00`).toISOString() }));
