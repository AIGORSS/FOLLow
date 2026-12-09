/**
 * Grupos e subgrupos do diagnóstico (Documento Mestre AutoSyn, §8) e o catálogo padrão
 * oferecido em Ajustes → Serviços. A oficina pode criar outros grupos livremente.
 */
export type GrupoDiagnostico = { nome: string; subgrupos: string[] };

export const GRUPOS_PADRAO: GrupoDiagnostico[] = [
  { nome: "Suspensão", subgrupos: ["Amortecedores", "Bieletas", "Buchas", "Bandejas", "Terminais", "Braços axiais", "Molas", "Coxins"] },
  { nome: "Freios", subgrupos: ["Pastilhas", "Discos", "Lonas e tambores", "Fluido", "Cilindros e flexíveis", "Freio de mão"] },
  { nome: "Direção", subgrupos: ["Caixa de direção", "Bomba hidráulica", "Alinhamento e balanceamento", "Coluna e barra"] },
  { nome: "Motor", subgrupos: ["Óleo e filtros", "Correias", "Arrefecimento", "Ignição", "Injeção", "Vazamentos", "Juntas e retentores"] },
  { nome: "Transmissão", subgrupos: ["Embreagem", "Câmbio", "Homocinéticas", "Semieixos"] },
  { nome: "Elétrica", subgrupos: ["Bateria", "Alternador", "Motor de partida", "Iluminação", "Chicotes e módulos"] },
  { nome: "Ar-condicionado", subgrupos: ["Gás", "Filtro de cabine", "Compressor", "Condensador e evaporador"] },
  { nome: "Pneus e rodas", subgrupos: ["Pneus", "Rodas", "Rolamentos"] },
  { nome: "Escapamento", subgrupos: ["Silencioso", "Catalisador", "Coletor e juntas"] },
];

export type ServicoPadrao = { nome: string; grupo: string; subgrupo: string; tempo_minutos: number };

/** Serviços mais comuns, sem preço: a oficina define o valor depois. */
export const CATALOGO_PADRAO: ServicoPadrao[] = [
  { grupo: "Suspensão", subgrupo: "Amortecedores", nome: "Troca de amortecedores dianteiros (par)", tempo_minutos: 120 },
  { grupo: "Suspensão", subgrupo: "Amortecedores", nome: "Troca de amortecedores traseiros (par)", tempo_minutos: 90 },
  { grupo: "Suspensão", subgrupo: "Bieletas", nome: "Troca de bieletas (par)", tempo_minutos: 40 },
  { grupo: "Suspensão", subgrupo: "Buchas", nome: "Troca de buchas da bandeja", tempo_minutos: 90 },
  { grupo: "Suspensão", subgrupo: "Bandejas", nome: "Troca de bandeja", tempo_minutos: 60 },
  { grupo: "Suspensão", subgrupo: "Terminais", nome: "Troca de terminal de direção", tempo_minutos: 40 },
  { grupo: "Suspensão", subgrupo: "Braços axiais", nome: "Troca de braço axial", tempo_minutos: 60 },
  { grupo: "Freios", subgrupo: "Pastilhas", nome: "Troca de pastilhas dianteiras", tempo_minutos: 40 },
  { grupo: "Freios", subgrupo: "Discos", nome: "Troca de discos e pastilhas dianteiros", tempo_minutos: 80 },
  { grupo: "Freios", subgrupo: "Lonas e tambores", nome: "Troca de lonas traseiras", tempo_minutos: 70 },
  { grupo: "Freios", subgrupo: "Fluido", nome: "Troca do fluido de freio", tempo_minutos: 40 },
  { grupo: "Direção", subgrupo: "Alinhamento e balanceamento", nome: "Alinhamento", tempo_minutos: 30 },
  { grupo: "Direção", subgrupo: "Alinhamento e balanceamento", nome: "Balanceamento (4 rodas)", tempo_minutos: 40 },
  { grupo: "Motor", subgrupo: "Óleo e filtros", nome: "Troca de óleo e filtro", tempo_minutos: 30 },
  { grupo: "Motor", subgrupo: "Óleo e filtros", nome: "Troca de filtro de ar", tempo_minutos: 10 },
  { grupo: "Motor", subgrupo: "Óleo e filtros", nome: "Troca de filtro de combustível", tempo_minutos: 30 },
  { grupo: "Motor", subgrupo: "Correias", nome: "Troca de correia dentada", tempo_minutos: 180 },
  { grupo: "Motor", subgrupo: "Correias", nome: "Troca de correia do alternador", tempo_minutos: 40 },
  { grupo: "Motor", subgrupo: "Arrefecimento", nome: "Troca do líquido de arrefecimento", tempo_minutos: 50 },
  { grupo: "Motor", subgrupo: "Ignição", nome: "Troca de velas", tempo_minutos: 40 },
  { grupo: "Motor", subgrupo: "Injeção", nome: "Limpeza de bicos injetores", tempo_minutos: 90 },
  { grupo: "Transmissão", subgrupo: "Embreagem", nome: "Troca do kit de embreagem", tempo_minutos: 240 },
  { grupo: "Transmissão", subgrupo: "Homocinéticas", nome: "Troca de junta homocinética", tempo_minutos: 90 },
  { grupo: "Elétrica", subgrupo: "Bateria", nome: "Troca de bateria", tempo_minutos: 20 },
  { grupo: "Elétrica", subgrupo: "Iluminação", nome: "Troca de lâmpada", tempo_minutos: 15 },
  { grupo: "Ar-condicionado", subgrupo: "Gás", nome: "Carga de gás do ar-condicionado", tempo_minutos: 60 },
  { grupo: "Ar-condicionado", subgrupo: "Filtro de cabine", nome: "Troca do filtro de cabine", tempo_minutos: 15 },
  { grupo: "Pneus e rodas", subgrupo: "Rolamentos", nome: "Troca de rolamento de roda", tempo_minutos: 70 },
];

/** Grupos para escolher: os padrão mais os que a oficina já usa no catálogo. */
export function gruposDisponiveis(usados: { grupo: string | null; subgrupo: string | null }[]): GrupoDiagnostico[] {
  const mapa = new Map(GRUPOS_PADRAO.map((g) => [g.nome, new Set(g.subgrupos)]));
  for (const u of usados) {
    if (!u.grupo) continue;
    const subs = mapa.get(u.grupo) ?? new Set<string>();
    if (u.subgrupo) subs.add(u.subgrupo);
    mapa.set(u.grupo, subs);
  }
  return [...mapa].map(([nome, subs]) => ({ nome, subgrupos: [...subs] }));
}

/** Rótulo "Grupo › Subgrupo" (ou "Sem grupo"). */
export const rotuloGrupo = (grupo: string | null, subgrupo?: string | null) =>
  grupo ? (subgrupo ? `${grupo} › ${subgrupo}` : grupo) : "Sem grupo";
