import { atrasado, COLUNAS_PATIO } from "@/lib/os";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";

/** Carro aberto, já no formato que o painel mostra. */
export type CarroPainel = {
  id: string;
  numero: number;
  status: StatusAtendimento;
  placa: string;
  marca?: string | null;
  veiculo: string;
  cliente: string;
  previsao: string | null;
  atrasado: boolean;
};

export type Filtro =
  | { tipo: "todos" | "aguardando" | "servico" | "prontos" | "atrasados" }
  | { tipo: "status"; status: StatusAtendimento };

export const STATUS_SERVICO: StatusAtendimento[] = ["aguardando_pecas", "em_execucao", "controle_qualidade"];

export function filtrarCarros(carros: CarroPainel[], f: Filtro): CarroPainel[] {
  switch (f.tipo) {
    case "todos": return carros;
    case "aguardando": return carros.filter((c) => c.status === "aguardando_aprovacao");
    case "servico": return carros.filter((c) => STATUS_SERVICO.includes(c.status));
    case "prontos": return carros.filter((c) => c.status === "pronto");
    case "atrasados": return carros.filter((c) => c.atrasado);
    case "status": return carros.filter((c) => c.status === f.status);
  }
}

export const mesmoFiltro = (a: Filtro | null, b: Filtro) =>
  a !== null && a.tipo === b.tipo && (a.tipo !== "status" || (b.tipo === "status" && a.status === b.status));

export function tituloFiltro(f: Filtro): string {
  switch (f.tipo) {
    case "todos": return "Todos os veículos no pátio";
    case "aguardando": return "Aguardando aprovação do orçamento";
    case "servico": return "Em serviço";
    case "prontos": return "Prontos para retirada";
    case "atrasados": return "Atrasados";
    case "status": return NOMES_STATUS[f.status];
  }
}

/** Quantidade de carros por etapa do pátio, na ordem do fluxo. */
export function porEtapa(carros: Pick<CarroPainel, "status">[]) {
  return COLUNAS_PATIO.map((status) => ({
    status,
    rotulo: NOMES_STATUS[status],
    quantidade: carros.filter((c) => c.status === status).length,
  }));
}

/** "há 5 min", "há 3 h", "há 2 dias". */
export function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 60000));
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return `há ${d} ${d === 1 ? "dia" : "dias"}`;
}

const UM_DIA = 24 * 3600 * 1000;

export type Atencao = {
  chave: string;
  atendimentoId: string;
  numero: number;
  placa: string;
  marca?: string | null;
  veiculo: string;
  cliente: string;
  motivo: "atrasado" | "orcamento" | "pronto" | "pecas" | "sem_responsavel";
  texto: string;
  /** Link do WhatsApp com mensagem pronta, quando faz sentido falar com o cliente. */
  whatsapp?: string | null;
  /** Peças a receber (botão de 1 toque). */
  pecas?: { id: string; descricao: string }[];
};

export const ROTULO_MOTIVO: Record<Atencao["motivo"], string> = {
  atrasado: "Atrasado",
  orcamento: "Orçamento parado",
  pronto: "Aguardando retirada",
  pecas: "Peças a receber",
  sem_responsavel: "Sem responsável",
};

type EntradaAtencao = {
  carros: (CarroPainel & { previsaoIso: string | null; mecanicoId: string | null; telefone: string | null })[];
  orcamentosEnviados: { atendimentoId: string; enviadoEm: string; token: string }[];
  pecasPendentes: { id: string; atendimentoId: string; descricao: string }[];
  prontoDesde: Map<string, string>;
  linkWhats: (telefone: string | null, texto: string) => string | null;
  origem: string;
  oficina: string;
  agora?: number;
};

/** Fila do que precisa de ação da equipe do balcão, do mais urgente para o menos. */
export function itensAtencao(e: EntradaAtencao): Atencao[] {
  const agora = e.agora ?? Date.now();
  const itens: Atencao[] = [];
  const base = (c: EntradaAtencao["carros"][number]) => ({
    atendimentoId: c.id, numero: c.numero, placa: c.placa, marca: c.marca, veiculo: c.veiculo, cliente: c.cliente,
  });
  const primeiro = (nome: string) => nome.split(" ")[0] || nome;
  const carro = (c: CarroPainel) => [c.veiculo, c.placa].filter(Boolean).join(" · ");

  for (const c of e.carros) {
    if (c.previsaoIso && atrasado(c.previsaoIso, c.status, agora)) {
      itens.push({ ...base(c), chave: `atrasado-${c.id}`, motivo: "atrasado", texto: `Previsão era ${c.previsao} · ${haQuanto(c.previsaoIso, agora).replace("há", "atrasado há")}` });
    }
  }
  for (const o of e.orcamentosEnviados) {
    const c = e.carros.find((x) => x.id === o.atendimentoId);
    if (!c || c.status !== "aguardando_aprovacao" || agora - new Date(o.enviadoEm).getTime() < UM_DIA) continue;
    const msg = `Olá, ${primeiro(c.cliente)}! Passando para lembrar do orçamento do seu ${carro(c)}. Você pode ver e aprovar por aqui: ${e.origem}/o/${o.token}\n\n${e.oficina}`;
    itens.push({ ...base(c), chave: `orcamento-${c.id}`, motivo: "orcamento", texto: `Orçamento enviado ${haQuanto(o.enviadoEm, agora)}, sem resposta`, whatsapp: e.linkWhats(c.telefone, msg) });
  }
  for (const c of e.carros) {
    const desde = e.prontoDesde.get(c.id);
    if (c.status !== "pronto" || !desde || agora - new Date(desde).getTime() < UM_DIA) continue;
    const msg = `Olá, ${primeiro(c.cliente)}! Seu ${carro(c)} está pronto e aguardando retirada.\n\n${e.oficina}`;
    itens.push({ ...base(c), chave: `pronto-${c.id}`, motivo: "pronto", texto: `Pronto ${haQuanto(desde, agora)}, aguardando retirada`, whatsapp: e.linkWhats(c.telefone, msg) });
  }
  for (const c of e.carros) {
    if (c.status !== "aguardando_pecas") continue;
    const pecas = e.pecasPendentes.filter((p) => p.atendimentoId === c.id).map(({ id, descricao }) => ({ id, descricao }));
    if (!pecas.length) continue;
    itens.push({ ...base(c), chave: `pecas-${c.id}`, motivo: "pecas", texto: `${pecas.length} peça(s) a receber`, pecas });
  }
  for (const c of e.carros) {
    if (STATUS_SERVICO.includes(c.status) && !c.mecanicoId) {
      itens.push({ ...base(c), chave: `sem-${c.id}`, motivo: "sem_responsavel", texto: "Em serviço sem mecânico responsável" });
    }
  }
  return itens;
}
