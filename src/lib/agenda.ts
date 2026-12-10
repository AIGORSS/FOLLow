import { z } from "zod";
import { normalizarPlaca, somenteDigitos, validarPlaca } from "@/lib/validacao";

export type StatusAgendamento = "solicitado" | "agendado" | "confirmado" | "chegou" | "faltou" | "cancelado";

export const NOMES_STATUS_AGENDAMENTO: Record<StatusAgendamento, string> = {
  solicitado: "Pedido pela internet",
  agendado: "Agendado",
  confirmado: "Confirmado",
  chegou: "Chegou",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

/** Agendamentos que ainda ocupam horário. */
export const STATUS_ATIVOS: StatusAgendamento[] = ["agendado", "confirmado"];

/** Ocupam vaga na agenda (inclui o pedido feito pela internet, enquanto a oficina não responde). */
export const STATUS_OCUPAM: StatusAgendamento[] = ["solicitado", "agendado", "confirmado", "chegou"];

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
  origem: "equipe" | "online";
  motivo_recusa: string | null;
};

export const SELECAO_AGENDAMENTO =
  "id, nome, telefone, placa, veiculo_descricao, servico, observacoes, inicio, duracao_min, mecanico_id, status, atendimento_id, cliente_id, veiculo_id, token_publico, confirmado_pelo_cliente, lembrete_enviado_em, origem, motivo_recusa, veiculos(placa, marca, modelo)";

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
  tipo: "confirmacao" | "lembrete" | "aceito",
) {
  const primeiro = a.nome.trim().split(/\s+/)[0];
  const carro = a.placa ? ` (${a.placa})` : "";
  const quando = dataHoraTexto(a.inicio);
  if (tipo === "aceito")
    return `Olá, ${primeiro}! Recebemos o seu pedido e o horário está confirmado na ${oficina}: ${quando}${carro} — ${a.servico}.\nSe não puder vir, desmarque por aqui: ${link}`;
  return tipo === "lembrete"
    ? `Olá, ${primeiro}! Passando para lembrar do seu horário na ${oficina}: ${quando}${carro} — ${a.servico}.\nConfirme ou desmarque por aqui: ${link}`
    : `Olá, ${primeiro}! Seu horário na ${oficina} ficou marcado para ${quando}${carro} — ${a.servico}.\nPor favor, confirme por aqui: ${link}`;
}

/** Resposta ao pedido que a oficina não pode atender, com o link para escolher outro horário. */
export function mensagemRecusa(a: Pick<Agendamento, "nome" | "inicio">, oficina: string, motivo: string | null, linkAgenda: string | null) {
  const primeiro = a.nome.trim().split(/\s+/)[0];
  return `Olá, ${primeiro}! Aqui é da ${oficina}. Infelizmente não conseguimos atender no horário pedido (${dataHoraTexto(a.inicio)})`
    + (motivo ? `: ${motivo}` : ".")
    + (linkAgenda ? `\nSe quiser, escolha outro horário por aqui: ${linkAgenda}` : "\nPodemos combinar outro horário por aqui mesmo.");
}

// ---------------------------------------------------------------------------
// Agenda online (página pública /agendar/<link>)
// ---------------------------------------------------------------------------

export const NOMES_DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

/** Sugestão de link a partir do nome da oficina: "Auto Center São José" → "auto-center-sao-jose". */
export function sugerirLinkAgenda(nome: string): string {
  const base = nome
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 40).replace(/-+$/g, "");
  return base.length >= 3 ? base : `oficina-${base || "nova"}`.slice(0, 40);
}

export const LINK_AGENDA_VALIDO = /^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$/;

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido");
const horaOpcional = z.string().optional().transform((v) => v || null).pipe(hora.nullable());
const inteiro = (min: number, max: number, msg: string) => z.coerce.number().int(msg).min(min, msg).max(max, msg);

export const esquemaAgendaOnline = z.object({
  agenda_online: z.string().optional().transform((v) => v === "on"),
  agenda_link: z.string().trim().toLowerCase().refine((v) => LINK_AGENDA_VALIDO.test(v), "Use de 3 a 40 letras minúsculas, números e hífen"),
  agenda_dias: z.string().transform((v) => v.split(",").filter(Boolean).map(Number)).pipe(
    z.array(z.number().int().min(0).max(6)).min(1, "Marque ao menos um dia"),
  ),
  agenda_abre: hora,
  agenda_fecha: hora,
  agenda_sabado_fecha: horaOpcional,
  agenda_pausa_inicio: horaOpcional,
  agenda_pausa_fim: horaOpcional,
  agenda_intervalo_min: inteiro(15, 240, "Entre 15 e 240 minutos"),
  agenda_vagas: inteiro(1, 20, "Entre 1 e 20"),
  agenda_antecedencia_horas: inteiro(0, 168, "Entre 0 e 168 horas"),
  agenda_janela_dias: inteiro(1, 90, "Entre 1 e 90 dias"),
  agenda_tipos: z.string().transform((v) => [...new Set(v.split("\n").map((t) => t.trim()).filter(Boolean))]).pipe(
    z.array(z.string().max(60, "Cada tipo com até 60 letras")).min(1, "Informe ao menos um tipo").max(8, "No máximo 8 tipos"),
  ),
  agenda_aviso: z.string().trim().max(300, "Até 300 caracteres").optional().transform((v) => v || null),
}).superRefine((d, ctx) => {
  if (d.agenda_abre >= d.agenda_fecha) ctx.addIssue({ code: "custom", path: ["agenda_fecha"], message: "Precisa ser depois da abertura" });
  if (d.agenda_sabado_fecha && d.agenda_sabado_fecha <= d.agenda_abre)
    ctx.addIssue({ code: "custom", path: ["agenda_sabado_fecha"], message: "Precisa ser depois da abertura" });
  if (Boolean(d.agenda_pausa_inicio) !== Boolean(d.agenda_pausa_fim))
    ctx.addIssue({ code: "custom", path: ["agenda_pausa_fim"], message: "Informe o início e o fim da pausa" });
  else if (d.agenda_pausa_inicio && d.agenda_pausa_fim && d.agenda_pausa_inicio >= d.agenda_pausa_fim)
    ctx.addIssue({ code: "custom", path: ["agenda_pausa_fim"], message: "Precisa ser depois do início" });
});

/** Dados do pedido feito na página pública (a regra final fica no banco). */
export const esquemaPedidoOnline = z.object({
  link: z.string().trim().toLowerCase().regex(LINK_AGENDA_VALIDO),
  tipo: z.string().trim().min(1, "Escolha o tipo de atendimento").max(60),
  inicio: z.iso.datetime({ offset: true, message: "Escolha o horário" }),
  nome: z.string().trim().min(2, "Informe o seu nome").max(120),
  telefone: z.string().transform(somenteDigitos).refine((v) => v.length >= 10 && v.length <= 13, "Informe o WhatsApp com DDD"),
  placa: z.string().transform(normalizarPlaca).refine(validarPlaca, "Placa inválida"),
  veiculo: opcionalTexto(120),
  observacoes: opcionalTexto(500),
  aceite: z.literal("on", { message: "É preciso concordar para enviar" }),
});

function opcionalTexto(max: number) {
  return z.string().trim().max(max, `Até ${max} caracteres`).optional().transform((v) => v || null);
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
