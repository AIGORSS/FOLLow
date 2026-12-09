/**
 * Dados do cartão do veículo: modelo base (para a foto de referência), motorização,
 * combustível, logo da marca e cor do desenho. Também lê as respostas da Wikipédia
 * e do Wikimedia Commons (a busca é feita pelo navegador, ver foto-modelo.tsx).
 */

const semAcento = (v: string) => v.normalize("NFKD").replace(/[̀-ͯ]/g, "");
const normal = (v: string) => semAcento(v).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Palavras que indicam versão/carroceria, não o nome do modelo. */
const VERSAO = new Set(["sedan", "hatch", "hatchback", "sw", "wagon", "cabine", "cab", "pick", "pickup", "van", "furgao", "coupe", "cupe", "conv", "cabrio", "flex", "turbo", "aut", "mec", "new", "novo", "nova"]);

/**
 * Nome base do modelo, sem versão e motor: "Civic Sedan EXL 2.0 Flex 16V Aut." → "Civic";
 * "Grand Siena ATTRACTIVE 1.4" → "Grand Siena"; "T-Cross Comfortline 1.0" → "T-Cross".
 * Para nomes digitados à mão ("civic exl"), usa as primeiras palavras do mesmo jeito.
 */
export function modeloBase(modelo: string | null | undefined): string {
  const palavras = (modelo ?? "").trim().split(/\s+/).filter(Boolean);
  const base: string[] = [];
  for (const p of palavras) {
    const limpa = semAcento(p).replace(/[^A-Za-z0-9!-]/g, "");
    if (!limpa) break;
    if (base.length > 0) {
      if (/\d/.test(limpa) || VERSAO.has(limpa.toLowerCase())) break;
      // Siglas de versão em maiúsculas (EXL, LTZ, ATTRACTIVE).
      if (limpa.length > 1 && limpa === limpa.toUpperCase()) break;
    }
    base.push(p.replace(/[.,]+$/, ""));
    // Nomes com hífen já identificam o modelo (T-Cross, HR-V).
    if (base.length === 2 || p.includes("-")) break;
  }
  if (base.length === 2) {
    // A segunda palavra só fica quando faz parte do nome (Grand Siena, Corolla Cross, Range Rover).
    const primeira = normal(base[0]);
    const segunda = normal(base[1]);
    if (!PREFIXOS.has(primeira) && !SEGUNDA.has(segunda)) return base[0];
  }
  return base.join(" ");
}
const PREFIXOS = new Set(["grand", "santa", "space", "range", "new", "nova", "novo", "c4", "up"]);
const SEGUNDA = new Set(["cross", "sport", "tracker", "touring", "cherokee", "vitara"]);

/** Chave da foto do modelo: "honda civic". */
export function chaveModelo(marca: string | null | undefined, modelo: string | null | undefined): string | null {
  const m = normal(marcaCurta(marca ?? ""));
  const b = normal(modeloBase(modelo));
  if (!m || !b) return null;
  return `${m} ${b}`.slice(0, 80);
}

/** "GM - Chevrolet" → "Chevrolet"; "VW - VolksWagen" → "Volkswagen"; "Caoa Chery/Chery" → "Chery". */
export function marcaCurta(marca: string): string {
  const t = marca.trim();
  const depois = t.includes(" - ") ? t.split(" - ").pop()! : t.includes("/") ? t.split("/").pop()! : t;
  const n = normal(depois);
  if (n === "volkswagen") return "Volkswagen";
  if (n === "kia motors") return "Kia";
  return depois.trim();
}

/** Motorização a partir do nome FIPE/do modelo: "Civic EXL 2.0 Flex 16V Aut." → "2.0"; "Polo 1.0 TSI" → "1.0 Turbo". */
export function motorizacaoDe(nome: string | null | undefined): string | null {
  const n = nome ?? "";
  const cilindrada = n.match(/(?:^|[\s(])(\d\.\d)(?=\D|$)/);
  if (!cilindrada) return /\b(el[eé]trico|EV)\b/i.test(n) ? "Elétrico" : null;
  const turbo = /\b(turbo|tsi|tb|thp|tfsi|gti|ecoboost|tjet|t-jet|200tsi|250tsi)\b/i.test(n);
  return turbo ? `${cilindrada[1]} Turbo` : cilindrada[1];
}

export const COMBUSTIVEIS = ["Flex", "Gasolina", "Etanol", "Diesel", "Elétrico", "Híbrido", "GNV"] as const;

/** Combustível pelo nome FIPE (que traz "Flex") ou pelo combustível do ano ("2018 Gasolina"). */
export function combustivelDe(nomeModelo: string | null | undefined, combustivelAno?: string | null): string | null {
  const n = normal(nomeModelo ?? "");
  if (/\bflex\b|\btotalflex\b/.test(n)) return "Flex";
  if (/\bhibrido\b|\bhybrid\b|\bhev\b|\bphev\b/.test(n)) return "Híbrido";
  if (/\beletrico\b|\bev\b/.test(n)) return "Elétrico";
  const a = normal(combustivelAno ?? "");
  if (a.includes("flex")) return "Flex";
  if (a.includes("diesel")) return "Diesel";
  if (a.includes("alcool") || a.includes("etanol")) return "Etanol";
  if (a.includes("eletric")) return "Elétrico";
  if (a.includes("hibrid")) return "Híbrido";
  if (a.includes("gasolina")) return "Gasolina";
  return null;
}

/** Logos disponíveis em /public/marcas (conjunto car-logos-dataset; marcas registradas, uso só para identificação). */
const LOGOS = new Set([
  "aston-martin", "acura", "alfa-romeo", "audi", "bmw", "byd", "changan", "cadillac", "chery", "chrysler", "citroen", "daewoo",
  "daihatsu", "denza", "dodge", "foton", "ferrari", "fiat", "ford", "geely", "chevrolet", "great-wall", "hafei", "honda", "hyundai",
  "iveco", "isuzu", "jac", "jaecoo", "jaguar", "jeep", "jetour", "kia", "lamborghini", "lifan", "lobini", "lada", "land-rover",
  "leapmotor", "lexus", "lotus", "mg", "mini", "mahindra", "maserati", "mazda", "mclaren", "mercedes-benz", "mercury", "mitsubishi",
  "nissan", "omoda", "peugeot", "plymouth", "pontiac", "porsche", "ram", "renault", "rolls-royce", "rover", "ssangyong", "saab",
  "saturn", "seat", "subaru", "suzuki", "toyota", "troller", "volkswagen", "volvo", "zeekr", "smart", "baic-motor", "dongfeng",
  "gac-group", "haval",
]);
const APELIDOS: Record<string, string> = {
  vw: "volkswagen", volks: "volkswagen", gm: "chevrolet", chevy: "chevrolet", "caoa chery": "chery", "caoa changan": "changan",
  gwm: "great-wall", "kia motors": "kia", mercedes: "mercedes-benz", "mercedes benz": "mercedes-benz", citroen: "citroen",
  "land rover": "land-rover", "alfa romeo": "alfa-romeo", "aston martin": "aston-martin", "rolls royce": "rolls-royce",
  baic: "baic-motor", dfsk: "dongfeng", gac: "gac-group",
};

/** Arquivo do logo da marca (ou null quando não temos). */
export function logoMarca(marca: string | null | undefined): string | null {
  if (!marca) return null;
  const candidatos = [normal(marca), normal(marcaCurta(marca)), normal(marca.split(/[\s/-]/)[0] ?? "")];
  for (const c of candidatos) {
    const slug = APELIDOS[c] ?? c.replace(/ /g, "-");
    if (LOGOS.has(slug)) return `/marcas/${slug}.png`;
  }
  return null;
}

const CORES: [RegExp, string][] = [
  [/pret|black|grafite escur/, "#1f2937"],
  [/branc|white|perol/, "#f8fafc"],
  [/prata|silver|cinza claro/, "#cbd5e1"],
  [/cinza|grafite|chumbo|gray|grey/, "#64748b"],
  [/vermelh|red|vinho|bordo/, "#b91c1c"],
  [/azul|blue|marinho/, "#1d4ed8"],
  [/verde|green/, "#15803d"],
  [/amarel|yellow|dourad/, "#eab308"],
  [/laranja|orange|cobre/, "#ea580c"],
  [/marrom|bege|brown|caramelo|areia/, "#92400e"],
  [/rosa|pink|lilas|roxo|violet/, "#a21caf"],
];

/** Cor do desenho do carro a partir da cor cadastrada ("Prata", "branco perolizado"...). */
export function corDoCarro(cor: string | null | undefined): string {
  const n = normal(cor ?? "");
  return CORES.find(([r]) => r.test(n))?.[1] ?? "#94a3b8";
}

// ---------------------------------------------------------------------------
// Wikipédia / Wikimedia Commons
// ---------------------------------------------------------------------------

export type FotoWiki = { url: string; pagina: string; credito: string | null; licenca: string | null; artigo: string };

type PaginaBusca = { index?: number; title?: string; pageimage?: string };

/** Escolhe o artigo da busca cujo título tem o modelo e que tem imagem (ignora logos e SVG). */
export function escolherArtigo(resposta: unknown, marca: string, base: string): { artigo: string; arquivo: string } | null {
  const paginas = Object.values(((resposta as { query?: { pages?: Record<string, PaginaBusca> } })?.query?.pages) ?? {});
  const alvo = normal(base).split(" ")[0];
  const m = normal(marcaCurta(marca));
  const ok = paginas
    .filter((p) => p.title && p.pageimage)
    .filter((p) => normal(p.title!).split(" ").includes(alvo) || normal(p.title!).replace(/ /g, "").includes(alvo.replace(/ /g, "")))
    .filter((p) => !/\.svg$/i.test(p.pageimage!) && !/logo|emblem|badge|brasao/i.test(p.pageimage!))
    .sort((a, b) => {
      // Prefere o título com a marca ("Honda Civic") e depois a ordem da busca.
      const ma = normal(a.title!).includes(m) ? 0 : 1;
      const mb = normal(b.title!).includes(m) ? 0 : 1;
      return ma - mb || (a.index ?? 99) - (b.index ?? 99);
    });
  return ok[0] ? { artigo: ok[0].title!, arquivo: ok[0].pageimage! } : null;
}

const semHtml = (v: string) => v.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** Lê a resposta do Commons (imageinfo + extmetadata). Arquivo que não está no Commons (não livre) é recusado. */
export function lerImagemCommons(resposta: unknown, artigo: string): FotoWiki | null {
  type Info = { thumburl?: string; url?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> };
  const paginas = Object.values(((resposta as { query?: { pages?: Record<string, { missing?: string; imageinfo?: Info[] }> } })?.query?.pages) ?? {});
  const info = paginas.find((p) => p.imageinfo?.length && p.missing === undefined)?.imageinfo?.[0];
  if (!info) return null;
  const url = info.thumburl ?? info.url;
  const pagina = info.descriptionurl;
  if (!url?.startsWith("https://upload.wikimedia.org/") || !pagina?.startsWith("https://commons.wikimedia.org/")) return null;
  const meta = info.extmetadata ?? {};
  const autor = meta.Artist?.value ? semHtml(meta.Artist.value) : null;
  const licenca = meta.LicenseShortName?.value ? semHtml(meta.LicenseShortName.value) : null;
  if (licenca && /fair use|non-free|uso restrito/i.test(licenca)) return null;
  return { url, pagina, credito: autor ? autor.slice(0, 200) : null, licenca: licenca ? licenca.slice(0, 60) : null, artigo };
}

type VeiculoBuscavel = {
  marca: string | null; modelo: string | null; ano: number | null; versao?: string | null;
  motorizacao?: string | null; combustivel?: string | null; cor?: string | null;
};

/**
 * Busca de veículo por descrição ("civic 2018", "honda 2.0", "onix prata"): o banco filtra pela
 * palavra mais longa e o restante é conferido aqui, palavra por palavra. `q` já vem de limparBusca.
 */
export function buscaPorDescricao(q: string): { filtros: string[]; confere: (v: VeiculoBuscavel) => boolean } | null {
  const palavras = q.split(" ").filter((p) => p.length > 0);
  if (palavras.length < 2) return null;
  const textuais = palavras.filter((p) => /[a-zA-ZÀ-ú]/.test(p));
  const base = (textuais.length ? textuais : palavras).reduce((a, b) => (b.length > a.length ? b : a));
  const filtros = [`modelo.ilike.%${base}%`, `marca.ilike.%${base}%`, `versao.ilike.%${base}%`, `motorizacao.ilike.%${base}%`];
  if (/^(19|20)\d{2}$/.test(base)) filtros.push(`ano.eq.${base}`);
  const termos = palavras.map((p) => semAcento(p).toLowerCase());
  return {
    filtros,
    confere: (v) => {
      const texto = semAcento([v.marca, v.modelo, v.versao, v.ano, v.motorizacao, v.combustivel, v.cor].filter(Boolean).join(" ")).toLowerCase();
      return termos.every((t) => texto.includes(t));
    },
  };
}
