import { z } from "zod";
import type { Avaria, ItemChecklist, Medida, ModeloChecklist, OpcoesItem, Pertence, SituacaoItem, TipoVeiculo, VistaCarro } from "@/lib/tipos";

/** Agrupa itens por categoria, preservando a ordem de aparição. */
export function agruparPorCategoria<T extends { categoria: string }>(itens: T[]): [string, (T & { indice: number })[]][] {
  const grupos = new Map<string, (T & { indice: number })[]>();
  itens.forEach((item, indice) => {
    const lista = grupos.get(item.categoria) ?? [];
    lista.push({ ...item, indice });
    grupos.set(item.categoria, lista);
  });
  return [...grupos.entries()];
}

export function resumoItens(itens: ItemChecklist[]) {
  const r = { total: itens.length, ok: 0, atencao: 0, avaria: 0, ausente: 0, pendente: 0 };
  for (const i of itens) {
    if (i.situacao === "ok") r.ok++;
    else if (i.situacao === "atencao") r.atencao++;
    else if (i.situacao === "avaria") r.avaria++;
    else if (i.situacao === "ausente") r.ausente++;
    else r.pendente++;
  }
  return r;
}

/** Cria os itens de um check-list novo a partir do modelo. */
export const itensDoModelo = (modelo: Pick<ModeloChecklist, "itens">): ItemChecklist[] =>
  modelo.itens.map((i) => ({
    categoria: i.categoria, item: i.item, situacao: null, ...(i.medida ? { medida: i.medida, valor: null } : {}),
    ...(i.opcoes ? { opcoes: i.opcoes } : {}),
  }));

type ItemModelo = ModeloChecklist["itens"][number];

const numero = (t: string | undefined) => {
  if (t == null) return undefined;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

/** Lê "[mm min 1,6 atenção 3]" no fim de um item. */
export function lerMedida(texto: string): { item: string; medida?: Medida } {
  const m = texto.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (!m) return { item: texto };
  const partes = m[2].trim().split(/\s+/);
  const unidade = partes[0]?.slice(0, 10);
  if (!unidade || /^\d/.test(unidade)) return { item: texto };
  const medida: Medida = { unidade };
  for (let k = 1; k < partes.length; k++) {
    const chave = partes[k].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const v = numero(partes[k + 1]);
    if (v === undefined) continue;
    if (chave === "min") { medida.min = v; k++; }
    else if (chave === "atencao") { medida.atencao = v; k++; }
  }
  return { item: m[1].trim() || texto, medida };
}

const fmtNum = (n: number) => String(n).replace(".", ",");

export function textoMedida(m: Medida) {
  return [m.unidade, m.min != null && `min ${fmtNum(m.min)}`, m.atencao != null && `atenção ${fmtNum(m.atencao)}`]
    .filter(Boolean).join(" ");
}

/**
 * Texto editável do modelo: uma linha por item, no formato "Categoria: Item".
 * Linhas sem ":" usam a última categoria vista. "[unidade min X atenção Y]" no fim
 * transforma o item numa medição (ex.: "Pneus: Dianteiro esquerdo [mm min 1,6 atenção 3]").
 */
export function textoParaItensModelo(texto: string): ItemModelo[] {
  const itens: ItemModelo[] = [];
  let categoriaAtual = "Geral";
  const incluir = (bruto: string) => {
    const { texto: semOpcoes, opcoes } = lerOpcoes(bruto);
    const { item, medida } = lerMedida(semOpcoes);
    itens.push({ categoria: categoriaAtual, item, ...(medida ? { medida } : {}), ...(opcoes ? { opcoes } : {}) });
  };
  for (const bruta of texto.split("\n")) {
    const linha = bruta.trim();
    if (!linha) continue;
    const pos = linha.indexOf(":");
    if (pos > 0) {
      const categoria = linha.slice(0, pos).trim();
      const item = linha.slice(pos + 1).trim();
      categoriaAtual = categoria || categoriaAtual;
      if (item) incluir(item);
    } else {
      incluir(linha);
    }
  }
  return itens;
}

const TEXTO_OPCOES: Record<OpcoesItem, string> = { todas: "todas", presenca: "presença", sem_ausente: "sem ausente" };

/** Lê "{presença}", "{sem ausente}" ou "{todas}" no fim de um item do modelo (antes ou depois da medida). */
export function lerOpcoes(texto: string): { texto: string; opcoes?: OpcoesItem } {
  const m = texto.match(/^(.*?)\s*\{([^}]+)\}\s*(\[[^\]]*\])?\s*$/);
  if (!m) return { texto };
  const chave = normalizar(m[2]).trim().replace(/\s+/g, " ");
  const opcoes: OpcoesItem | undefined =
    chave.startsWith("presen") ? "presenca" : chave.startsWith("sem aus") ? "sem_ausente" : chave === "todas" ? "todas" : undefined;
  if (!opcoes) return { texto };
  return { texto: [m[1].trim(), m[3]].filter(Boolean).join(" "), opcoes };
}

export const itensModeloParaTexto = (itens: ItemModelo[]) =>
  itens.map((i) => `${i.categoria}: ${i.item}${i.medida ? ` [${textoMedida(i.medida)}]` : ""}${i.opcoes ? ` {${TEXTO_OPCOES[i.opcoes]}}` : ""}`).join("\n");

const PEDE_PRESENCA = /(acessori|documento)/;
const NUNCA_AUSENTE = /(nivel|oleo|fluido|liquido|arrefec|luzes|luz de|bateria|tensao|calibr)/;

/** Respostas do item: a escolhida no modelo ou a deduzida (acessórios: Presente/Ausente; fluidos, luzes e medições: sem Ausente). */
export function opcoesItem(i: { categoria: string; item: string; medida?: Medida; opcoes?: OpcoesItem }): OpcoesItem {
  if (i.opcoes) return i.opcoes;
  if (i.medida) return "sem_ausente";
  if (PEDE_PRESENCA.test(normalizar(i.categoria))) return "presenca";
  if (NUNCA_AUSENTE.test(normalizar(i.item))) return "sem_ausente";
  return "todas";
}

/** Botões de resposta do item, com o rótulo certo ("OK" vira "Presente" em acessórios). */
export function situacoesDoItem(i: Parameters<typeof opcoesItem>[0]): { valor: Exclude<SituacaoItem, null>; rotulo: string }[] {
  const o = opcoesItem(i);
  if (o === "presenca") return [{ valor: "ok", rotulo: "Presente" }, { valor: "ausente", rotulo: "Ausente" }];
  const base = SITUACOES.map(({ valor, rotulo }) => ({ valor, rotulo }));
  return o === "sem_ausente" ? base.filter((s) => s.valor !== "ausente") : base;
}

/** Itens ainda sem resposta que o "Tudo OK no que falta" marca (medições com limite precisam ser medidas). */
export function pendentesParaTudoOk(itens: { situacao: SituacaoItem; medida?: Medida; valor?: number | null }[]): number[] {
  return itens.flatMap((i, k) =>
    !i.situacao && !(i.medida && (i.medida.min != null || i.medida.atencao != null) && i.valor == null) ? [k] : []);
}

/** Situação sugerida pela medição: abaixo do mínimo é Problema, abaixo do limite de atenção é Atenção. */
export function situacaoPorMedida(valor: number | null | undefined, medida: Medida | undefined): SituacaoItem {
  if (valor == null || !medida || (medida.min == null && medida.atencao == null)) return null;
  if (medida.min != null && valor < medida.min) return "avaria";
  if (medida.atencao != null && valor < medida.atencao) return "atencao";
  return "ok";
}

const idCurto = z.string().regex(/^[a-z0-9]{1,16}$/);

const textoCurto = (max: number) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const esquemaDadosChecklist = z.object({
  km: z.number().int().min(0).max(9_999_999).nullable(),
  combustivel: z.union([z.literal(0), z.literal(25), z.literal(50), z.literal(75), z.literal(100)]).nullable(),
  itens: z
    .array(
      z.object({
        categoria: z.string().trim().min(1).max(80),
        item: z.string().trim().min(1).max(120),
        situacao: z.enum(["ok", "atencao", "avaria", "ausente"]).nullable(),
        obs: z.string().trim().max(300).optional(),
        orcado: z.boolean().optional(),
        medida: z.object({
          unidade: z.string().trim().min(1).max(10),
          min: z.number().optional(),
          atencao: z.number().optional(),
        }).optional(),
        valor: z.number().min(0).max(1_000_000).nullable().optional(),
        opcoes: z.enum(["todas", "presenca", "sem_ausente"]).optional(),
      }),
    )
    .max(300),
  avarias: z
    .array(
      z.object({
        id: idCurto.optional(),
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        tipo: z.enum(["risco", "amassado", "trinca", "quebrado", "faltando", "observacao", "outro"]),
        descricao: z.string().trim().max(200),
        preexistente: z.boolean().optional(),
        vista: z.enum(["cima", "frente", "traseira", "esquerda", "direita"]).optional(),
      }),
    )
    .max(60),
  pertences: z
    .array(
      z.object({
        id: idCurto,
        descricao: z.string().trim().min(1, "Descreva o pertence.").max(120),
        devolvido: z.boolean().nullable().optional(),
      }),
    )
    .max(50)
    .default([]),
  objetos: textoCurto(1000),
  observacoes: textoCurto(2000),
  /** Quando a pessoa começou a preencher (no aparelho). O banco grava só a primeira vez. */
  iniciado_em: z.iso.datetime({ offset: true }).nullable().optional(),
});

export type DadosChecklist = z.infer<typeof esquemaDadosChecklist>;

export const corAvaria: Record<Avaria["tipo"], string> = {
  risco: "#f59e0b",
  amassado: "#ea580c",
  trinca: "#b91c1c",
  quebrado: "#dc2626",
  faltando: "#0891b2",
  observacao: "#64748b",
  outro: "#6366f1",
};

/**
 * Nome da região do carro a partir do ponto marcado na silhueta (vista de cima,
 * x e y em % da largura/altura; o desenho tem 200 × 400 e a frente fica em cima).
 */
export function regiaoAvaria(x: number, y: number, vista: VistaCarro = "cima"): string {
  if (vista === "frente" || vista === "traseira") return regiaoFrenteTraseira(x * 2, y * 1.4, vista === "traseira");
  if (vista === "esquerda" || vista === "direita") return regiaoLateral(vista === "direita" ? 400 - x * 4 : x * 4, y * 1.6, vista);
  const X = x * 2, Y = y * 4;
  const lado = X < 100 ? "esquerda" : "direita";
  const ladoM = X < 100 ? "esquerdo" : "direito";
  const naLateral = X < 58 || X > 142;
  if (naLateral && Y >= 124 && Y <= 140 && (X < 44 || X > 156)) return `Retrovisor ${ladoM}`;
  if ((X < 44 || X > 156) && Y >= 76 && Y <= 128) return `Roda dianteira ${lado}`;
  if ((X < 44 || X > 156) && Y >= 286 && Y <= 338) return `Roda traseira ${lado}`;
  if (Y < 40) return "Para-choque dianteiro";
  if (Y > 356) return "Para-choque traseiro";
  if (naLateral) {
    if (Y < 124) return `Para-lama dianteiro ${ladoM}`;
    if (Y < 200) return `Porta dianteira ${lado}`;
    if (Y < 278) return `Porta traseira ${lado}`;
    return `Para-lama traseiro ${ladoM}`;
  }
  if (Y < 114) return "Capô";
  if (Y < 162) return "Para-brisa";
  if (Y < 276) return "Teto";
  if (Y < 322) return "Vidro traseiro";
  return "Tampa do porta-malas";
}

/** Frente/traseira (200 × 140). Na frente, o lado direito do carro fica à esquerda de quem olha. */
function regiaoFrenteTraseira(X: number, Y: number, traseira: boolean): string {
  const esquerdaDoCarro = traseira ? X < 100 : X >= 100;
  const ladoM = esquerdaDoCarro ? "esquerdo" : "direito";
  const ladoF = esquerdaDoCarro ? "esquerda" : "direita";
  if ((X < 36 || X > 164) && Y >= 40 && Y < 58) return `Retrovisor ${ladoM}`;
  if (Y < 18) return "Teto";
  if (Y < 56) return traseira ? "Vidro traseiro" : "Para-brisa";
  if ((X < 42 || X > 158) && Y >= 102) return `Roda ${traseira ? "traseira" : "dianteira"} ${ladoF}`;
  if (Y < 92 && (X < 64 || X > 136)) return `${traseira ? "Lanterna" : "Farol"} ${ladoM}`;
  if (traseira) return Y < 92 ? "Tampa do porta-malas" : "Para-choque traseiro";
  return Y < 74 ? "Capô" : Y < 92 ? "Grade" : "Para-choque dianteiro";
}

/** Lateral (400 × 160) com a frente à esquerda; a direita chega aqui já espelhada. */
function regiaoLateral(X: number, Y: number, lado: "esquerda" | "direita"): string {
  const ladoM = lado === "esquerda" ? "esquerdo" : "direito";
  const perto = (cx: number) => Math.hypot(X - cx, Y - 120) <= 30;
  if (perto(85)) return `Roda dianteira ${lado}`;
  if (perto(315)) return `Roda traseira ${lado}`;
  if (X >= 100 && X <= 126 && Y >= 52 && Y <= 70) return `Retrovisor ${ladoM}`;
  if (X < 26) return "Para-choque dianteiro";
  if (X > 374) return "Para-choque traseiro";
  if (Y < 26 && X > 140 && X < 310) return "Teto";
  if (Y < 64 && X >= 118 && X <= 330) return X < 207 ? `Vidro da porta dianteira ${lado}` : `Vidro da porta traseira ${lado}`;
  if (Y > 108 && X > 118 && X < 290) return `Soleira ${ladoM}`;
  if (X < 118) return `Para-lama dianteiro ${ladoM}`;
  if (X < 207) return `Porta dianteira ${lado}`;
  if (X < 296) return `Porta traseira ${lado}`;
  return `Para-lama traseiro ${ladoM}`;
}

/** Vista em que a avaria foi marcada (as antigas, sem vista, são de cima). */
export const vistaDe = (a: Pick<Avaria, "vista">): VistaCarro => a.vista ?? "cima";

export const VISTAS: { id: VistaCarro; rotulo: string }[] = [
  { id: "cima", rotulo: "Cima" },
  { id: "frente", rotulo: "Frente" },
  { id: "traseira", rotulo: "Traseira" },
  { id: "esquerda", rotulo: "Esquerda" },
  { id: "direita", rotulo: "Direita" },
];

/** Rótulos e cores dos estados de um item. "avaria" aparece como "Problema". */
export const SITUACOES: { valor: Exclude<SituacaoItem, null>; rotulo: string; texto: string }[] = [
  { valor: "ok", rotulo: "OK", texto: "text-green-700" },
  { valor: "atencao", rotulo: "Atenção", texto: "text-amber-700" },
  { valor: "avaria", rotulo: "Problema", texto: "text-red-700" },
  { valor: "ausente", rotulo: "Ausente", texto: "text-slate-600" },
];
/** Id de âncora de uma categoria de itens ("Acessórios e documentos" → "cat-acessorios-e-documentos"). */
export const idCategoria = (categoria: string) =>
  "cat-" + categoria.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export type Pendencia = { secao: string; texto: string };

/** O que ainda falta no check-list, na ordem da tela: km, fotos obrigatórias e itens de cada categoria. */
export function pendenciasChecklist(p: {
  km: number | null; fotosFaltando: number; itens: { categoria: string; situacao: SituacaoItem }[];
}): Pendencia[] {
  const lista: Pendencia[] = [];
  if (p.km == null) lista.push({ secao: "entrada", texto: "km" });
  if (p.fotosFaltando > 0) lista.push({ secao: "fotos-veiculo", texto: `${p.fotosFaltando} ${p.fotosFaltando === 1 ? "foto" : "fotos"}` });
  for (const [categoria, itens] of agruparPorCategoria(p.itens)) {
    const n = itens.filter((i) => !i.situacao).length;
    if (n > 0) lista.push({ secao: idCategoria(categoria), texto: `${n} em ${categoria}` });
  }
  return lista;
}

/** Confere o km digitado com o último conhecido do veículo. Devolve um aviso ou null. */
export function avisoKm(km: number | null, anterior: number | null | undefined): string | null {
  if (km == null || anterior == null || anterior <= 0) return null;
  const fmt = (n: number) => n.toLocaleString("pt-BR");
  if (km < anterior) return `Menor que o último registro deste veículo (${fmt(anterior)} km). Confira o painel.`;
  if (km - anterior > 20000) return `${fmt(km - anterior)} km a mais que o último registro (${fmt(anterior)} km). Confira se não sobrou um dígito.`;
  return null;
}

/** Minutos entre o início e o fim do preenchimento (null se faltar um dos dois). */
export function duracaoMinutos(inicio: string | null | undefined, fim: string | null | undefined): number | null {
  if (!inicio || !fim) return null;
  const ms = Date.parse(fim) - Date.parse(inicio);
  return Number.isFinite(ms) && ms >= 0 ? Math.max(1, Math.round(ms / 60000)) : null;
}

/** "8 min", "1 h 05 min"; acima de 1 dia, "mais de 1 dia". */
export function textoDuracao(minutos: number | null): string | null {
  if (minutos == null) return null;
  if (minutos < 60) return `${minutos} min`;
  if (minutos >= 24 * 60) return "mais de 1 dia";
  return `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, "0")} min`;
}

/** Tempo médio de preenchimento (min), ignorando valores acima de 4 h (check-list esquecido aberto). */
export function tempoMedioMinutos(lista: { iniciado_em: string | null; finalizado_em: string | null }[]): number | null {
  const v = lista.map((c) => duracaoMinutos(c.iniciado_em, c.finalizado_em)).filter((m): m is number => m != null && m <= 240);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

const MEDIDA_SULCO: Medida = { unidade: "mm", min: 1.6, atencao: 3 };

/**
 * Inclui no modelo as medições recomendadas: sulco (mm) nos pneus, tensão (V) na bateria
 * e um item de calibragem (psi). Itens que já medem algo ficam como estão.
 */
export function incluirMedicoesRecomendadas(itens: ItemModelo[]): { itens: ItemModelo[]; incluidas: number } {
  let incluidas = 0;
  const novos = itens.map((i) => {
    if (i.medida) return i;
    const cat = normalizar(i.categoria);
    const nome = normalizar(i.item);
    let medida: Medida | undefined;
    if (cat.startsWith("pneu") && /(dianteir|traseir|estepe)/.test(nome)) medida = MEDIDA_SULCO;
    else if (/bateria/.test(nome) || (cat.startsWith("bateria") && /tens/.test(nome))) medida = { unidade: "V", min: 12, atencao: 12.4 };
    else if (/calibr/.test(nome)) medida = { unidade: "psi" };
    if (!medida) return i;
    incluidas++;
    return { ...i, medida };
  });
  const pneus = novos.filter((i) => normalizar(i.categoria).startsWith("pneu"));
  if (pneus.length && !novos.some((i) => /calibr/.test(normalizar(i.item)))) {
    const pos = novos.lastIndexOf(pneus[pneus.length - 1]) + 1;
    novos.splice(pos, 0, { categoria: pneus[0].categoria, item: "Calibragem", medida: { unidade: "psi" } });
    incluidas++;
  }
  return { itens: novos, incluidas };
}

export const rotuloSituacao = (s: SituacaoItem, item?: Parameters<typeof opcoesItem>[0]) =>
  item && s === "ok" && opcoesItem(item) === "presenca" ? "Presente" : SITUACOES.find((x) => x.valor === s)?.rotulo ?? "—";

/** Fotos guiadas do veículo. As obrigatórias precisam existir para finalizar o check-list de entrada. */
export const POSICOES_FOTO = [
  { id: "frente", rotulo: "Frente", obrigatoria: true },
  { id: "traseira", rotulo: "Traseira", obrigatoria: true },
  { id: "lateral_esquerda", rotulo: "Lateral esquerda", obrigatoria: true },
  { id: "lateral_direita", rotulo: "Lateral direita", obrigatoria: true },
  { id: "painel", rotulo: "Painel (km e combustível)", obrigatoria: true },
  { id: "interior", rotulo: "Interior", obrigatoria: false },
  { id: "porta_malas", rotulo: "Porta-malas", obrigatoria: false },
] as const;

/** Posições obrigatórias ainda sem foto. */
export function posicoesFaltando(referencias: (string | null | undefined)[]) {
  const tem = new Set(referencias);
  return POSICOES_FOTO.filter((p) => p.obrigatoria && !tem.has(`slot:${p.id}`));
}

/** Identificador curto para avarias e pertences (vincula as fotos). */
export const novoId = () => Math.random().toString(36).slice(2, 10) || "x";

type Referenciavel = { referencia?: string | null };

/** Separa fotos por vínculo: posição, avaria, item, pertence e avulsas. */
export function agruparFotos<T extends Referenciavel>(fotos: T[]) {
  const por = (prefixo: string) => {
    const m = new Map<string, T[]>();
    for (const f of fotos) {
      if (!f.referencia?.startsWith(`${prefixo}:`)) continue;
      const chave = f.referencia.slice(prefixo.length + 1);
      m.set(chave, [...(m.get(chave) ?? []), f]);
    }
    return m;
  };
  return {
    posicao: por("slot"),
    avaria: por("avaria"),
    item: por("item"),
    pertence: por("pertence"),
    video: por("video"),
    avulsas: fotos.filter((f) => !f.referencia),
  };
}

/** Legenda legível de uma foto vinculada. */
export function legendaFoto(
  referencia: string | null | undefined,
  dados: { itens: { item: string }[]; avarias: { id?: string }[]; pertences?: { id: string; descricao: string }[] | null },
): string | null {
  if (!referencia) return null;
  const [tipo, chave] = referencia.split(":");
  if (tipo === "slot") return POSICOES_FOTO.find((p) => p.id === chave)?.rotulo ?? null;
  if (tipo === "avaria") {
    const n = dados.avarias.findIndex((a) => a.id === chave);
    return n >= 0 ? `Avaria ${n + 1}` : "Avaria";
  }
  if (tipo === "item") return dados.itens[Number(chave)]?.item ?? null;
  if (tipo === "pertence") return dados.pertences?.find((p) => p.id === chave)?.descricao ?? "Pertence";
  if (tipo === "video") return "Vídeo da volta no carro";
  return null;
}

/** Texto da marca d'água gravada na foto: data/hora local e placa. */
export function textoMarcaDagua(data: Date, placa: string | null) {
  const quando = data.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo",
  }).replace(",", "");
  return [quando, placa].filter(Boolean).join(" · ");
}

// ---------------------------------------------------------------------------
// Comparação entrada × saída
// ---------------------------------------------------------------------------

type ParaComparar = {
  km: number | null; combustivel: number | null;
  itens: ItemChecklist[]; avarias: Avaria[]; pertences?: Pertence[] | null;
};

const rank: Record<string, number> = { ok: 0, atencao: 1, avaria: 2, ausente: 2 };

export type MudancaItem = {
  item: string; categoria: string; de: SituacaoItem; para: SituacaoItem;
  valorDe: number | null; valorPara: number | null; unidade?: string;
  sentido: "melhorou" | "piorou" | "igual";
};

export function compararChecklists(entrada: ParaComparar, saida: ParaComparar) {
  const chave = (i: { categoria: string; item: string }) => `${i.categoria}\u0000${i.item}`;
  const naEntrada = new Map(entrada.itens.map((i) => [chave(i), i]));
  const mudancas: MudancaItem[] = [];
  for (const s of saida.itens) {
    const e = naEntrada.get(chave(s));
    if (!e) continue;
    const mudouSituacao = Boolean(s.situacao && e.situacao && s.situacao !== e.situacao);
    const mudouValor = s.valor != null && e.valor != null && s.valor !== e.valor;
    if (!mudouSituacao && !mudouValor) continue;
    const rs = rank[s.situacao ?? ""] ?? 0;
    const re = rank[e.situacao ?? ""] ?? 0;
    mudancas.push({
      item: s.item, categoria: s.categoria, de: e.situacao, para: s.situacao,
      valorDe: e.valor ?? null, valorPara: s.valor ?? null, unidade: s.medida?.unidade,
      sentido: !mudouSituacao ? "igual" : rs < re ? "melhorou" : rs > re ? "piorou" : "igual",
    });
  }
  const pertences = saida.pertences ?? [];
  return {
    kmRodados: entrada.km != null && saida.km != null ? saida.km - entrada.km : null,
    combustivel: { entrada: entrada.combustivel, saida: saida.combustivel },
    mudancas,
    pioraram: mudancas.filter((m) => m.sentido === "piorou").length,
    melhoraram: mudancas.filter((m) => m.sentido === "melhorou").length,
    avariasEntrada: entrada.avarias.filter((a) => a.tipo !== "observacao").length,
    avariasNovas: saida.avarias.filter((a) => !a.preexistente && a.tipo !== "observacao").length,
    pertencesNaoDevolvidos: pertences.filter((p) => !p.devolvido).map((p) => p.descricao),
  };
}

// ---------------------------------------------------------------------------
// Histórico de condição do veículo
// ---------------------------------------------------------------------------

export type ChecklistHistorico = ParaComparar & {
  id: string; tipo: "entrada" | "saida"; finalizado_em: string | null; numero: number; atendimento_id: string;
};

export function historicoVeiculo(lista: ChecklistHistorico[]) {
  const ordenada = [...lista].filter((c) => c.finalizado_em).sort((a, b) => a.finalizado_em!.localeCompare(b.finalizado_em!));
  const visitas = ordenada.map((c) => {
    const r = resumoItens(c.itens);
    return {
      id: c.id, tipo: c.tipo, data: c.finalizado_em!, numero: c.numero, atendimento_id: c.atendimento_id, km: c.km,
      problemas: c.itens.filter((i) => i.situacao === "avaria").map((i) => i.item),
      atencao: c.itens.filter((i) => i.situacao === "atencao").map((i) => i.item),
      avarias: c.avarias.length, ok: r.ok,
    };
  });
  // Medições ao longo do tempo, por item (ex.: sulco de cada pneu).
  const medicoes = new Map<string, { item: string; unidade: string; pontos: { data: string; km: number | null; valor: number }[] }>();
  for (const c of ordenada) {
    for (const i of c.itens) {
      if (i.valor == null || !i.medida) continue;
      const k = `${i.categoria}: ${i.item}`;
      const m = medicoes.get(k) ?? { item: k, unidade: i.medida.unidade, pontos: [] };
      m.pontos.push({ data: c.finalizado_em!, km: c.km, valor: i.valor });
      medicoes.set(k, m);
    }
  }
  const ultimaEntrada = [...ordenada].reverse().find((c) => c.tipo === "entrada");
  return {
    visitas: visitas.reverse(),
    medicoes: [...medicoes.values()],
    /** Avarias do último check-list de entrada assinado, para marcar como pré-existentes. */
    avariasAnteriores: ultimaEntrada?.avarias ?? [],
  };
}

// ---------------------------------------------------------------------------
// Modelos: sugestão pelo relato e modelos prontos
// ---------------------------------------------------------------------------

const normalizar = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Palavras do relato que apontam para um tema de modelo (chave = início do nome do modelo). */
const SINONIMOS_MODELO: Record<string, string[]> = {
  frei: ["frea", "frenag", "pastilh", "disco de freio", "fluido"],
  pneu: ["calibr", "alinham", "balance", "furad", "estepe"],
  suspens: ["amortec", "batend", "mola", "bandeja"],
  revis: ["oleo", "filtro", "troca de oleo", "mil km"],
  eletric: ["bateri", "farol", "lampad", "partida", "nao liga", "injecao"],
  funilar: ["amass", "batid", "pintur", "colis", "risco"],
};

/** Escolhe o modelo cujo nome (ou tema) aparece no relato do cliente (ex.: "frear" → modelo "Freios"). */
export function sugerirModelo<T extends { id: string; nome: string }>(relato: string, modelos: T[]): T | null {
  const texto = normalizar(relato);
  if (texto.trim().length < 3) return null;
  let melhor: { m: T; pontos: number } | null = null;
  for (const m of modelos) {
    const palavras = normalizar(m.nome).split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && p !== "padrao" && p !== "completa" && p !== "completo");
    const radicais = palavras.flatMap((p) => [
      p.slice(0, Math.max(4, p.length - 2)),
      ...Object.entries(SINONIMOS_MODELO).filter(([k]) => p.startsWith(k)).flatMap(([, v]) => v),
    ]);
    const pontos = new Set(radicais.filter((r) => texto.includes(r))).size;
    if (pontos > 0 && (!melhor || pontos > melhor.pontos)) melhor = { m, pontos };
  }
  return melhor?.m ?? null;
}

/** Modelos prontos que o administrador pode adicionar com um toque (formato de texto do modelo). */
export const MODELOS_PRONTOS: { id: string; nome: string; texto: string; tipo_veiculo?: TipoVeiculo }[] = [
  {
    id: "freios",
    nome: "Freios",
    texto: [
      "Freios: Pastilha dianteira esquerda [mm min 3 atenção 5]",
      "Pastilha dianteira direita [mm min 3 atenção 5]",
      "Disco dianteiro (empeno/desgaste)",
      "Lona/pastilha traseira",
      "Fluido de freio (nível e cor)",
      "Freio de mão",
      "Ruído ao frear",
      "Externo: Lataria e para-choques",
      "Rodas e calotas",
    ].join("\n"),
  },
  {
    id: "pneus",
    nome: "Pneus e suspensão",
    texto: [
      "Pneus: Dianteiro esquerdo [mm min 1,6 atenção 3]",
      "Dianteiro direito [mm min 1,6 atenção 3]",
      "Traseiro esquerdo [mm min 1,6 atenção 3]",
      "Traseiro direito [mm min 1,6 atenção 3]",
      "Estepe [mm min 1,6 atenção 3]",
      "Calibragem",
      "Suspensão: Amortecedores dianteiros",
      "Amortecedores traseiros",
      "Buchas e bandejas",
      "Terminais e pivôs",
      "Alinhamento (puxando para o lado)",
      "Externo: Lataria e para-choques",
    ].join("\n"),
  },
  {
    id: "revisao",
    nome: "Revisão completa",
    texto: [
      "Motor: Nível do óleo",
      "Filtro de ar",
      "Correia dentada/acessórios",
      "Vazamentos",
      "Líquido de arrefecimento",
      "Bateria [V min 12 atenção 12,4]",
      "Freios: Pastilhas dianteiras [mm min 3 atenção 5]",
      "Fluido de freio",
      "Pneus: Dianteiros [mm min 1,6 atenção 3]",
      "Traseiros [mm min 1,6 atenção 3]",
      "Estepe",
      "Elétrica: Faróis e lanternas",
      "Setas e luz de freio",
      "Limpadores",
      "Interno: Painel sem alertas",
      "Ar-condicionado",
      "Externo: Lataria e para-choques",
      "Vidros e retrovisores",
    ].join("\n"),
  },
  {
    id: "eletrica",
    nome: "Elétrica e bateria",
    texto: [
      "Bateria: Tensão em repouso [V min 12 atenção 12,4]",
      "Tensão com motor ligado [V min 13,5]",
      "Terminais (zinabre)",
      "Iluminação: Faróis baixo/alto",
      "Lanternas e luz de freio",
      "Setas e pisca-alerta",
      "Painel: Luzes de alerta",
      "Vidros elétricos",
      "Travas",
      "Som/multimídia",
    ].join("\n"),
  },
  {
    id: "funilaria",
    nome: "Funilaria e pintura",
    texto: [
      "Frente: Capô",
      "Para-choque dianteiro",
      "Para-lamas",
      "Laterais: Portas esquerdas",
      "Portas direitas",
      "Soleiras",
      "Traseira: Tampa do porta-malas",
      "Para-choque traseiro",
      "Teto: Teto",
      "Vidros: Para-brisa",
      "Pintura: Brilho/oxidação",
    ].join("\n"),
  },
  {
    id: "moto",
    nome: "Moto",
    tipo_veiculo: "moto",
    texto: [
      "Externo: Carenagem e tanque",
      "Retrovisores",
      "Banco",
      "Escapamento",
      "Pneus: Dianteiro [mm min 1,6 atenção 2,5]",
      "Traseiro [mm min 1,6 atenção 2,5]",
      "Calibragem [psi]",
      "Freios: Pastilha dianteira",
      "Freio traseiro",
      "Fluido de freio (nível)",
      "Transmissão: Corrente/coroa/pinhão",
      "Folga da corrente",
      "Embreagem (cabo/manete)",
      "Motor: Nível do óleo",
      "Vazamentos",
      "Elétrica: Farol",
      "Lanterna e luz de freio",
      "Setas",
      "Buzina",
      "Bateria [V min 12 atenção 12,4]",
      "Painel: Luzes de alerta",
      "Acessórios: Capacete {presença}",
      "Baú/bagageiro {presença}",
      "Documentos: Documento do veículo {presença}",
    ].join("\n"),
  },
];

/**
 * Modelo para um novo atendimento, pelo tipo do veículo e pelo relato do cliente.
 * Só entram modelos do mesmo tipo (ou de qualquer tipo); entre eles, vence o que o relato
 * aponta; sem pista no relato, o padrão (se servir) ou o primeiro feito para esse tipo.
 */
export function escolherModelo<T extends { id: string; nome: string; padrao: boolean; tipo_veiculo?: TipoVeiculo | null }>(
  relato: string, tipo: TipoVeiculo | null | undefined, modelos: T[],
): { modelo: T | null; motivo: "relato" | "tipo" | "padrao" | null } {
  const t = tipo ?? "carro";
  const servem = modelos.filter((m) => !m.tipo_veiculo || m.tipo_veiculo === t);
  const candidatos = servem.length ? servem : modelos;
  const doTipo = candidatos.filter((m) => m.tipo_veiculo === t);
  // Relato primeiro entre os modelos feitos para o tipo, depois entre os genéricos.
  const peloRelato = sugerirModelo(relato, doTipo) ?? sugerirModelo(relato, candidatos);
  if (peloRelato) return { modelo: peloRelato, motivo: "relato" };
  const padrao = candidatos.find((m) => m.padrao);
  // Moto/utilitário com modelo próprio: usa o do tipo em vez do padrão genérico.
  if (doTipo.length && (!padrao || padrao.tipo_veiculo !== t) && t !== "carro") return { modelo: doTipo[0], motivo: "tipo" };
  if (padrao) return { modelo: padrao, motivo: "padrao" };
  if (doTipo.length) return { modelo: doTipo[0], motivo: "tipo" };
  return { modelo: candidatos[0] ?? null, motivo: null };
}
