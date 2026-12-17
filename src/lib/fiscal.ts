// Dados fiscais para emissão de duas notas separadas por atendimento:
// NFS-e (serviços, ISS, prefeitura) e NF-e (peças, ICMS, Sefaz).
import { somenteDigitos, validarCNPJ } from "@/lib/validacao";

export type RegimeTributario = "mei" | "simples_nacional" | "simples_excesso" | "lucro_presumido" | "lucro_real";
export type AmbienteFiscal = "homologacao" | "producao";

export const REGIMES: { valor: RegimeTributario; rotulo: string }[] = [
  { valor: "mei", rotulo: "MEI" },
  { valor: "simples_nacional", rotulo: "Simples Nacional" },
  { valor: "simples_excesso", rotulo: "Simples Nacional (excesso de sublimite)" },
  { valor: "lucro_presumido", rotulo: "Lucro Presumido" },
  { valor: "lucro_real", rotulo: "Lucro Real" },
];

/** No Simples (e MEI) a NF-e usa CSOSN (3 dígitos); nos demais, CST do ICMS (2 dígitos). */
export function usaCsosn(regime: RegimeTributario | null | undefined): boolean {
  return regime === "mei" || regime === "simples_nacional" || regime === "simples_excesso";
}

export const CSOSN: { valor: string; rotulo: string }[] = [
  { valor: "101", rotulo: "101 · Tributada com permissão de crédito" },
  { valor: "102", rotulo: "102 · Tributada sem permissão de crédito" },
  { valor: "103", rotulo: "103 · Isenção do ICMS por faixa de receita" },
  { valor: "201", rotulo: "201 · Com crédito e cobrança do ICMS por ST" },
  { valor: "202", rotulo: "202 · Sem crédito e com cobrança do ICMS por ST" },
  { valor: "300", rotulo: "300 · Imune" },
  { valor: "400", rotulo: "400 · Não tributada" },
  { valor: "500", rotulo: "500 · ICMS já cobrado por ST (peça comprada com ST)" },
  { valor: "900", rotulo: "900 · Outros" },
];

export const CST_ICMS: { valor: string; rotulo: string }[] = [
  { valor: "00", rotulo: "00 · Tributada integralmente" },
  { valor: "10", rotulo: "10 · Tributada e com cobrança do ICMS por ST" },
  { valor: "20", rotulo: "20 · Com redução de base de cálculo" },
  { valor: "40", rotulo: "40 · Isenta" },
  { valor: "41", rotulo: "41 · Não tributada" },
  { valor: "60", rotulo: "60 · ICMS cobrado anteriormente por ST" },
  { valor: "90", rotulo: "90 · Outras" },
];

export const CFOP_SUGERIDOS: { valor: string; rotulo: string }[] = [
  { valor: "5102", rotulo: "5102 · Venda de mercadoria de terceiros (dentro do estado)" },
  { valor: "5405", rotulo: "5405 · Venda de mercadoria com ST já recolhida (dentro do estado)" },
  { valor: "6102", rotulo: "6102 · Venda de mercadoria de terceiros (fora do estado)" },
  { valor: "6404", rotulo: "6404 · Venda de mercadoria com ST já recolhida (fora do estado)" },
];

export const ORIGENS: { valor: number; rotulo: string }[] = [
  { valor: 0, rotulo: "0 · Nacional" },
  { valor: 1, rotulo: "1 · Estrangeira, importação direta" },
  { valor: 2, rotulo: "2 · Estrangeira, adquirida no mercado interno" },
  { valor: 3, rotulo: "3 · Nacional com mais de 40% de conteúdo importado" },
  { valor: 4, rotulo: "4 · Nacional, produção por processo básico" },
  { valor: 5, rotulo: "5 · Nacional com até 40% de conteúdo importado" },
  { valor: 6, rotulo: "6 · Estrangeira, importação direta, sem similar nacional" },
  { valor: 7, rotulo: "7 · Estrangeira, mercado interno, sem similar nacional" },
  { valor: 8, rotulo: "8 · Nacional com mais de 70% de conteúdo importado" },
];

/** Código IBGE de cada UF: o código do município (7 dígitos) começa por ele. */
export const UFS: Record<string, string> = {
  RO: "11", AC: "12", AM: "13", RR: "14", PA: "15", AP: "16", TO: "17",
  MA: "21", PI: "22", CE: "23", RN: "24", PB: "25", PE: "26", AL: "27", SE: "28", BA: "29",
  MG: "31", ES: "32", RJ: "33", SP: "35",
  PR: "41", SC: "42", RS: "43",
  MS: "50", MT: "51", GO: "52", DF: "53",
};

/** Sugestões para oficina mecânica (o contador confirma). */
export const PADROES_OFICINA = {
  nfse_item_lc116: "14.01",
  nfse_codigo_tributacao: "140101",
  nfse_nbs: "120013100",
} as const;

export const validarNcm = (v: string) => /^\d{8}$/.test(v);
export const validarCest = (v: string) => /^\d{7}$/.test(v);
export const validarCfop = (v: string) => /^[56]\d{3}$/.test(v);
export const validarCep = (v: string) => /^\d{8}$/.test(v);
export const validarGtin = (v: string) => /^(\d{8}|\d{12,14})$/.test(v) && digitoGtinOk(v);
export const validarItemLc116 = (v: string) => /^\d{2}\.\d{2}$/.test(v);

export function validarIbge(codigo: string, uf?: string | null): boolean {
  if (!/^[1-5]\d{6}$/.test(codigo)) return false;
  return !uf || UFS[uf] === codigo.slice(0, 2);
}

/** Dígito verificador GTIN/EAN (módulo 10). */
function digitoGtinOk(v: string): boolean {
  const d = v.split("").map(Number);
  const dv = d.pop()!;
  const soma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10 === dv;
}

/** NBS aceita "1.2001.31.00" ou só dígitos; guarda 9 dígitos. */
export function normalizarNbs(v: string): string {
  return somenteDigitos(v);
}
export function formatarNbs(v: string | null | undefined): string {
  const d = somenteDigitos(v ?? "");
  return d.length === 9 ? `${d[0]}.${d.slice(1, 5)}.${d.slice(5, 7)}.${d.slice(7)}` : d;
}
export function formatarNcm(v: string | null | undefined): string {
  const d = somenteDigitos(v ?? "");
  return d.length === 8 ? `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}` : d;
}
export function formatarCep(v: string | null | undefined): string {
  const d = somenteDigitos(v ?? "");
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export type DadosFiscais = {
  razao_social: string | null;
  inscricao_estadual: string | null;
  inscricao_municipal: string | null;
  regime_tributario: RegimeTributario | null;
  cnae: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
  codigo_ibge: string | null;
  nfse_item_lc116: string | null;
  nfse_codigo_tributacao: string | null;
  nfse_nbs: string | null;
  nfse_aliquota_iss: number | null;
  nfse_iss_retido: boolean;
  nfe_cfop_interno: string | null;
  nfe_cfop_externo: string | null;
  nfe_cst_csosn: string | null;
  nfe_serie: number;
  nfe_proximo_numero: number;
  ambiente: AmbienteFiscal;
};

function pendenciasEmpresa(cnpj: string | null | undefined, f: Partial<DadosFiscais> | null): string[] {
  const p: string[] = [];
  if (!cnpj || !validarCNPJ(cnpj)) p.push("CNPJ da oficina (em Dados da oficina)");
  if (!f?.razao_social) p.push("Razão social");
  if (!f?.regime_tributario) p.push("Regime tributário");
  const enderecoOk = f?.cep && f.logradouro && f.numero && f.bairro && f.municipio && f.uf && f.codigo_ibge && validarIbge(f.codigo_ibge, f.uf);
  if (!enderecoOk) p.push("Endereço fiscal completo (com código IBGE do município)");
  return p;
}

/** O que falta para emitir a nota de serviço (NFS-e). */
export function pendenciasNfse(cnpj: string | null | undefined, f: Partial<DadosFiscais> | null): string[] {
  const p = pendenciasEmpresa(cnpj, f);
  if (!f?.inscricao_municipal) p.push("Inscrição municipal");
  if (!f?.nfse_item_lc116 && !f?.nfse_codigo_tributacao) p.push("Código do serviço (item da LC 116 ou tributação nacional)");
  if (f?.regime_tributario !== "mei" && f?.nfse_aliquota_iss == null) p.push("Alíquota do ISS");
  return p;
}

/** O que falta para emitir a nota de peças (NF-e). */
export function pendenciasNfe(cnpj: string | null | undefined, f: Partial<DadosFiscais> | null): string[] {
  const p = pendenciasEmpresa(cnpj, f);
  if (!f?.inscricao_estadual || f.inscricao_estadual === "ISENTO") p.push("Inscrição estadual (NF-e de venda exige IE)");
  if (!f?.nfe_cfop_interno) p.push("CFOP padrão dentro do estado");
  if (!f?.nfe_cst_csosn) p.push(usaCsosn(f?.regime_tributario) ? "CSOSN padrão" : "CST do ICMS padrão");
  else if (f.regime_tributario && usaCsosn(f.regime_tributario) !== (f.nfe_cst_csosn.length === 3)) {
    p.push(usaCsosn(f.regime_tributario) ? "Use CSOSN (3 dígitos) no Simples" : "Use CST do ICMS (2 dígitos) fora do Simples");
  }
  return p;
}

export type PecaFiscal = { ncm: string | null; origem: number | null; cfop?: string | null; cst_csosn?: string | null };

/** O que falta para a peça sair em NF-e (CFOP e CST em branco usam o padrão da oficina). */
export function pendenciasPeca(peca: PecaFiscal): string[] {
  const p: string[] = [];
  if (!peca.ncm) p.push("NCM");
  if (peca.origem == null) p.push("Origem");
  return p;
}

/** Indicador da IE do destinatário (indIEDest da NF-e). */
export type IndicadorIe = "contribuinte" | "isento" | "nao_contribuinte";
export const INDICADORES_IE: { valor: IndicadorIe; rotulo: string; dica: string }[] = [
  { valor: "contribuinte", rotulo: "Contribuinte do ICMS (tem IE)", dica: "Empresa com inscrição estadual ativa." },
  { valor: "isento", rotulo: "Isento de inscrição estadual", dica: "Contribuinte dispensado de IE." },
  { valor: "nao_contribuinte", rotulo: "Não contribuinte", dica: "Prestador de serviço, condomínio, órgão público sem IE." },
];

export type TomadorFiscal = {
  tipo_pessoa: "PF" | "PJ";
  nome: string | null;
  documento: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
  codigo_ibge?: string | null;
  indicador_ie?: IndicadorIe | null;
  inscricao_estadual?: string | null;
};

/** O que falta no cadastro do cliente PJ para sair como tomador/destinatário das notas. PF não exige nada além do que o balcão já pede. */
export function pendenciasTomador(c: TomadorFiscal): string[] {
  if (c.tipo_pessoa !== "PJ") return [];
  const p: string[] = [];
  if (!c.documento || !validarCNPJ(c.documento)) p.push("CNPJ");
  if (!c.nome?.trim()) p.push("Razão social");
  const enderecoOk = c.cep && c.logradouro && c.numero && c.bairro && c.municipio && c.uf && c.codigo_ibge && validarIbge(c.codigo_ibge, c.uf);
  if (!enderecoOk) p.push("Endereço completo (com número e código IBGE do município)");
  if (!c.indicador_ie) p.push("Situação da inscrição estadual");
  else if (c.indicador_ie === "contribuinte" && (!c.inscricao_estadual || c.inscricao_estadual === "ISENTO")) p.push("Inscrição estadual");
  return p;
}

/** Endereço em uma linha, a partir dos campos separados. */
export function montarEndereco(e: { logradouro?: string | null; numero?: string | null; complemento?: string | null; bairro?: string | null; municipio?: string | null; uf?: string | null }): string | null {
  if (!e.logradouro) return null;
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  const cidade = [e.municipio, e.uf].filter(Boolean).join("/");
  return [rua, e.complemento, e.bairro, cidade].filter(Boolean).join(" - ") || null;
}
