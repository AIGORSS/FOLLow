/** Conversões puras dos dados de veículo vindos da FIPE e da consulta de placa. */

/** "TOYOTA" → "Toyota"; "PRATA METALICO" → "Prata Metalico". Mantém siglas curtas (BMW, VW). */
export function capitalizar(v: string | null | undefined): string {
  const t = (v ?? "").trim().replace(/\s+/g, " ");
  if (!t) return "";
  return t
    .split(" ")
    .map((p) => (p.length <= 3 && /^[A-Z]+$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()))
    .join(" ");
}

/** "2013 Flex" → 2013; "32000 Diesel" (zero km na FIPE) → null. */
export function anoDaFipe(nome: string): number | null {
  const ano = Number(nome.match(/^(\d{4})\b/)?.[1]);
  return ano >= 1900 && ano <= 2100 ? ano : null;
}

/** Busca sem acento e sem diferença de maiúsculas. */
export const normalizarTexto = (v: string) =>
  v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export type VeiculoApi = {
  brand: string;
  model: string | null;
  version: string | null;
  manufacture_year: number | null;
  model_year: number | null;
  color: string | null;
  theft?: boolean;
};

export type DadosPlaca = { marca: string; modelo: string; ano: string; cor: string; roubo: boolean };

/** Converte a resposta da consulta de placa para os campos do cadastro. */
export function dadosDaConsulta(v: VeiculoApi): DadosPlaca {
  const ano = v.model_year ?? v.manufacture_year;
  return {
    marca: capitalizar(v.brand),
    // A versão FIPE é mais legível ("Etios X 1.3 Flex 16V 5p Mec."); o modelo do cadastro vem abreviado.
    modelo: (v.version ?? v.model ?? "").trim(),
    ano: ano ? String(ano) : "",
    cor: capitalizar(v.color),
    roubo: Boolean(v.theft),
  };
}
