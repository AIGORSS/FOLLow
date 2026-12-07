/**
 * Avisos do sininho: o que aconteceu na oficina nos últimos dias e merece atenção.
 * Nada é gravado: os avisos são montados a partir do que já existe (orçamentos respondidos,
 * comentários e pedidos de peça, assinaturas, horários confirmados, mudanças de etapa).
 * "Não lido" é controlado no próprio aparelho (data da última vez que a pessoa abriu o sino).
 */
import { NOMES_STATUS_ORCAMENTO, type StatusOrcamento } from "@/lib/orcamento";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";

export type TipoAvisoApp = "orcamento" | "comentario" | "peca" | "assinatura" | "agenda" | "etapa";

export type AvisoApp = {
  id: string;
  tipo: TipoAvisoApp;
  quando: string;
  titulo: string;
  texto: string;
  href: string;
};

export const DIAS_AVISOS = 7;
export const CHAVE_VISTO = "follow-avisos-visto";

type Atend = { numero: number; veiculos: { placa: string } | null } | null;
const rotulo = (a: Atend) =>
  a ? `Nº ${a.numero}${a.veiculos ? ` · ${formatarPlaca(a.veiculos.placa)}` : ""}` : "Atendimento";

export function avisoOrcamento(o: {
  id: string; atendimento_id: string; status: StatusOrcamento; respondido_em: string; resposta_nome: string | null; atendimentos: Atend;
}): AvisoApp {
  const quem = o.resposta_nome?.trim() || "Cliente";
  const acao = o.status === "recusado" ? "recusou o" : o.status === "aprovado_parcial" ? "aprovou parte do" : "aprovou o";
  return {
    id: `orc:${o.id}:${o.respondido_em}`,
    tipo: "orcamento",
    quando: o.respondido_em,
    titulo: `${quem} ${acao} orçamento`,
    texto: `${rotulo(o.atendimentos)} · ${NOMES_STATUS_ORCAMENTO[o.status]}`,
    href: `/atendimentos/${o.atendimento_id}?aba=orcamento`,
  };
}

export function avisoComentario(e: {
  id: string; atendimento_id: string; texto: string | null; created_at: string; autor: string | null; atendimentos: Atend;
}): AvisoApp {
  const texto = (e.texto ?? "").trim();
  const tipo: TipoAvisoApp = texto.startsWith("Pedido de peça") ? "peca" : /assinou o check-list/.test(texto) ? "assinatura" : "comentario";
  const titulo = tipo === "peca" ? "Pedido de peça" : tipo === "assinatura" ? "Check-list assinado" : `Comentário${e.autor ? ` de ${e.autor.split(" ")[0]}` : ""}`;
  return {
    id: `ev:${e.id}`,
    tipo,
    quando: e.created_at,
    titulo,
    texto: `${rotulo(e.atendimentos)} · ${texto.length > 120 ? `${texto.slice(0, 117)}…` : texto}`,
    href: `/atendimentos/${e.atendimento_id}${tipo === "peca" ? "?aba=servico" : "?aba=historico"}`,
  };
}

export function avisoEtapa(e: {
  id: string; atendimento_id: string; status: StatusAtendimento; created_at: string; atendimentos: Atend;
}): AvisoApp {
  return {
    id: `ev:${e.id}`,
    tipo: "etapa",
    quando: e.created_at,
    titulo: e.status === "em_execucao" ? "Carro liberado para o serviço" : `Etapa: ${NOMES_STATUS[e.status]}`,
    texto: rotulo(e.atendimentos),
    href: `/atendimentos/${e.atendimento_id}`,
  };
}

export function avisoAgenda(a: { id: string; nome: string; inicio: string; confirmado_em: string; servico: string }): AvisoApp {
  const dia = new Date(a.inicio).toLocaleString("pt-BR", {
    weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
  });
  return {
    id: `ag:${a.id}:${a.confirmado_em}`,
    tipo: "agenda",
    quando: a.confirmado_em,
    titulo: `${a.nome.split(" ")[0]} confirmou o horário`,
    texto: `${dia} · ${a.servico}`,
    href: `/agenda?dia=${a.inicio.slice(0, 10)}`,
  };
}

/** Mais recentes primeiro, sem repetidos, no máximo `limite`. */
export function ordenarAvisos(avisos: AvisoApp[], limite = 30) {
  const vistos = new Set<string>();
  return avisos
    .filter((a) => (vistos.has(a.id) ? false : (vistos.add(a.id), true)))
    .sort((a, b) => b.quando.localeCompare(a.quando))
    .slice(0, limite);
}

export function contarNaoLidos(avisos: AvisoApp[], vistoEm: string | null) {
  if (!vistoEm) return avisos.length;
  return avisos.filter((a) => a.quando > vistoEm).length;
}

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias". */
export function haQuanto(quando: string, agora = Date.now()) {
  const min = Math.max(0, Math.floor((agora - new Date(quando).getTime()) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.floor(min / 60)} h`;
  const dias = Math.floor(min / 1440);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}
