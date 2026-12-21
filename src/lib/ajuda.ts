import type { Papel } from "@/lib/tipos";

/** Vídeos de instrução (public/ajuda), gravados na oficina de demonstração. Sem áudio: cada etapa tem o nome na tela. */
export type IdVideo = "dono" | "balcao" | "mecanico" | "cliente";

export type Capitulo = { titulo: string; inicio: number; fim: number };

export type VideoAjuda = {
  id: IdVideo;
  titulo: string;
  vertical: boolean;
  capitulos: Capitulo[];
};

const cap = (titulo: string, inicio: string, fim: string): Capitulo => ({ titulo, inicio: seg(inicio), fim: seg(fim) });

/** "1:07" → 67. */
export function seg(t: string): number {
  const [m, s] = t.split(":").map(Number);
  return m * 60 + s;
}

/** "67" → "1:07". */
export function tempo(s: number): string {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

export const VIDEOS: Record<IdVideo, VideoAjuda> = {
  dono: {
    id: "dono", titulo: "Dono da oficina", vertical: false,
    capitulos: [
      cap("Painel: o resumo do dia", "0:07", "0:18"),
      cap("O que pede ação agora", "0:18", "0:30"),
      cap("Agenda de hoje e avisos", "0:30", "0:42"),
      cap("Números da oficina", "0:42", "0:54"),
      cap("Pátio: cada carro em uma coluna", "0:54", "1:07"),
      cap("Indicadores", "1:07", "1:18"),
      cap("Financeiro", "1:18", "1:29"),
      cap("Estoque e pedido ao fornecedor", "1:29", "1:41"),
      cap("Ajustes da oficina", "1:41", "1:52"),
      cap("Equipe e acessos", "1:52", "2:03"),
      cap("Logo e cor da oficina", "2:03", "2:17"),
    ],
  },
  balcao: {
    id: "balcao", titulo: "Balcão e atendimento", vertical: false,
    capitulos: [
      cap("Agenda do dia", "0:07", "0:22"),
      cap("O cliente chegou", "0:22", "0:30"),
      cap("Abrir o atendimento", "0:30", "0:40"),
      cap("Check-list: km e combustível", "0:40", "0:46"),
      cap("Fotos do veículo", "0:46", "0:58"),
      cap("Itens verificados", "0:58", "1:09"),
      cap("Avarias na lataria", "1:09", "1:17"),
      cap("Assinatura do cliente", "1:17", "1:27"),
      cap("Montar o orçamento", "1:27", "1:46"),
      cap("Enviar ao cliente", "1:46", "1:59"),
      cap("Acompanhar no Pátio", "1:59", "2:10"),
      cap("Entrega e pagamento", "2:10", "2:27"),
    ],
  },
  mecanico: {
    id: "mecanico", titulo: "Mecânico", vertical: true,
    capitulos: [
      cap("Minhas OS", "0:07", "0:18"),
      cap("Cronômetro da tarefa", "0:18", "0:27"),
      cap("Concluir e iniciar tarefas", "0:27", "0:37"),
      cap("Pedir uma peça", "0:37", "0:46"),
      cap("Fotos do serviço", "0:46", "0:56"),
      cap("Achado do diagnóstico", "0:56", "1:14"),
      cap("A peça chegou", "1:14", "1:26"),
      cap("Anotações rápidas", "1:26", "1:34"),
    ],
  },
  cliente: {
    id: "cliente", titulo: "O que o cliente vê", vertical: true,
    capitulos: [
      cap("Agendar pelo link da oficina", "0:07", "0:14"),
      cap("Serviço, dia e horário", "0:14", "0:23"),
      cap("Dados e pedido", "0:23", "0:41"),
      cap("Acompanhar o carro", "0:41", "0:52"),
      cap("Serviços e histórico", "0:52", "1:03"),
      cap("Orçamento pelo celular", "1:03", "1:16"),
      cap("Escolher o que aprovar", "1:16", "1:29"),
    ],
  },
};

/** Vídeos que cada perfil pode abrir (o primeiro é o do próprio perfil). */
export const VIDEOS_DO_PAPEL: Record<Papel, IdVideo[]> = {
  admin: ["dono", "balcao", "mecanico", "cliente"],
  atendente: ["balcao", "cliente", "mecanico"],
  mecanico: ["mecanico"],
};

type Regra = { rota: RegExp; papeis?: Papel[]; video: IdVideo; capitulo: string };

/** Da rota mais específica para a mais geral. */
const REGRAS: Regra[] = [
  { rota: /^\/atendimentos\/[^/]+\/checklist/, video: "balcao", capitulo: "Check-list: km e combustível" },
  { rota: /^\/atendimentos\/novo/, video: "balcao", capitulo: "O cliente chegou" },
  { rota: /^\/atendimentos\/[^/]+/, papeis: ["mecanico"], video: "mecanico", capitulo: "Concluir e iniciar tarefas" },
  { rota: /^\/atendimentos\/[^/]+/, video: "balcao", capitulo: "Montar o orçamento" },
  { rota: /^\/atendimentos/, video: "balcao", capitulo: "Abrir o atendimento" },
  { rota: /^\/minhas/, video: "mecanico", capitulo: "Minhas OS" },
  { rota: /^\/agenda/, video: "balcao", capitulo: "Agenda do dia" },
  { rota: /^\/patio/, papeis: ["admin"], video: "dono", capitulo: "Pátio: cada carro em uma coluna" },
  { rota: /^\/patio/, video: "balcao", capitulo: "Acompanhar no Pátio" },
  { rota: /^\/relatorios/, video: "dono", capitulo: "Indicadores" },
  { rota: /^\/financeiro/, video: "dono", capitulo: "Financeiro" },
  { rota: /^\/estoque/, video: "dono", capitulo: "Estoque e pedido ao fornecedor" },
  { rota: /^\/ajustes\/oficina/, video: "dono", capitulo: "Logo e cor da oficina" },
  { rota: /^\/ajustes\/agenda/, video: "cliente", capitulo: "Agendar pelo link da oficina" },
  { rota: /^\/ajustes/, video: "dono", capitulo: "Ajustes da oficina" },
  { rota: /^\/equipe/, video: "dono", capitulo: "Equipe e acessos" },
  { rota: /^\/$/, papeis: ["admin"], video: "dono", capitulo: "Painel: o resumo do dia" },
  { rota: /^\/$/, papeis: ["atendente"], video: "balcao", capitulo: "Agenda do dia" },
];

/** Qual vídeo e trecho abrir em cada tela. Sem regra, abre o vídeo do perfil desde o começo. */
export function trechoDaTela(rota: string, papel: Papel): { video: IdVideo; capitulo: number } {
  const permitidos = VIDEOS_DO_PAPEL[papel];
  for (const r of REGRAS) {
    if (!r.rota.test(rota) || (r.papeis && !r.papeis.includes(papel)) || !permitidos.includes(r.video)) continue;
    const i = VIDEOS[r.video].capitulos.findIndex((c) => c.titulo === r.capitulo);
    return { video: r.video, capitulo: Math.max(0, i) };
  }
  return { video: permitidos[0], capitulo: 0 };
}

/** Capítulo em andamento no segundo `t`. */
export function capituloEm(video: VideoAjuda, t: number): number {
  let atual = 0;
  video.capitulos.forEach((c, i) => { if (t >= c.inicio - 0.25) atual = i; });
  return atual;
}
