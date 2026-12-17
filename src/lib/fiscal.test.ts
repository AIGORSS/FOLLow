import { describe, expect, it } from "vitest";
import {
  formatarNbs, formatarNcm, montarEndereco, normalizarNbs, pendenciasNfe, pendenciasNfse, pendenciasPeca, pendenciasTomador,
  usaCsosn, validarCfop, validarGtin, validarIbge, validarNcm, type DadosFiscais,
} from "./fiscal";

const CNPJ = "11222333000181";
const completo: Partial<DadosFiscais> = {
  razao_social: "Oficina Modelo Ltda",
  regime_tributario: "simples_nacional",
  inscricao_estadual: "110042490114",
  inscricao_municipal: "12345",
  cep: "01001000", logradouro: "Praça da Sé", numero: "100", bairro: "Sé", municipio: "São Paulo", uf: "SP", codigo_ibge: "3550308",
  nfse_item_lc116: "14.01", nfse_aliquota_iss: 2,
  nfe_cfop_interno: "5405", nfe_cst_csosn: "500",
};

describe("validações fiscais", () => {
  it("NCM, CFOP e IBGE", () => {
    expect(validarNcm("87083090")).toBe(true);
    expect(validarNcm("8708")).toBe(false);
    expect(validarCfop("5405")).toBe(true);
    expect(validarCfop("1102")).toBe(false);
    expect(validarIbge("3550308", "SP")).toBe(true);
    expect(validarIbge("3550308", "RJ")).toBe(false);
    expect(validarIbge("9550308")).toBe(false);
  });
  it("GTIN confere o dígito", () => {
    expect(validarGtin("7891000315507")).toBe(true);
    expect(validarGtin("7891000315508")).toBe(false);
  });
  it("NBS e NCM formatados", () => {
    expect(normalizarNbs("1.2001.31.00")).toBe("120013100");
    expect(formatarNbs("120013100")).toBe("1.2001.31.00");
    expect(formatarNcm("87083090")).toBe("8708.30.90");
  });
  it("Simples usa CSOSN", () => {
    expect(usaCsosn("simples_nacional")).toBe(true);
    expect(usaCsosn("lucro_presumido")).toBe(false);
  });
});

describe("pendências", () => {
  it("oficina completa está pronta para as duas notas", () => {
    expect(pendenciasNfse(CNPJ, completo)).toEqual([]);
    expect(pendenciasNfe(CNPJ, completo)).toEqual([]);
  });
  it("sem dados fiscais lista o essencial", () => {
    const p = pendenciasNfse(null, null);
    expect(p).toContain("Razão social");
    expect(p.some((x) => x.startsWith("CNPJ"))).toBe(true);
  });
  it("NF-e exige IE e CSOSN compatível com o regime", () => {
    expect(pendenciasNfe(CNPJ, { ...completo, inscricao_estadual: "ISENTO" })).toHaveLength(1);
    expect(pendenciasNfe(CNPJ, { ...completo, nfe_cst_csosn: "60" })[0]).toMatch(/CSOSN/);
    expect(pendenciasNfe(CNPJ, { ...completo, regime_tributario: "lucro_presumido" })[0]).toMatch(/CST/);
  });
  it("MEI não precisa de alíquota de ISS", () => {
    expect(pendenciasNfse(CNPJ, { ...completo, regime_tributario: "mei", nfse_aliquota_iss: null })).toEqual([]);
  });
  it("peça precisa de NCM e origem", () => {
    expect(pendenciasPeca({ ncm: null, origem: null })).toEqual(["NCM", "Origem"]);
    expect(pendenciasPeca({ ncm: "87083090", origem: 0 })).toEqual([]);
  });
});

describe("cliente PJ como tomador", () => {
  const pj = {
    tipo_pessoa: "PJ" as const, nome: "Transportes Teste Ltda", documento: CNPJ,
    cep: "01001000", logradouro: "Praça da Sé", numero: "100", bairro: "Sé", municipio: "São Paulo", uf: "SP", codigo_ibge: "3550308",
    indicador_ie: "contribuinte" as const, inscricao_estadual: "110042490114",
  };
  it("PJ completo não tem pendências", () => expect(pendenciasTomador(pj)).toEqual([]));
  it("PF não exige dados fiscais", () => expect(pendenciasTomador({ tipo_pessoa: "PF", nome: "Ana", documento: null })).toEqual([]));
  it("aponta o que falta", () => {
    const p = pendenciasTomador({ ...pj, documento: "11222333000100", numero: null, indicador_ie: null });
    expect(p).toEqual(["CNPJ", "Endereço completo (com número e código IBGE do município)", "Situação da inscrição estadual"]);
  });
  it("contribuinte precisa da IE; não contribuinte não", () => {
    expect(pendenciasTomador({ ...pj, inscricao_estadual: null })).toEqual(["Inscrição estadual"]);
    expect(pendenciasTomador({ ...pj, indicador_ie: "nao_contribuinte", inscricao_estadual: null })).toEqual([]);
  });
  it("IBGE de outra UF é pendência", () => expect(pendenciasTomador({ ...pj, codigo_ibge: "3304557" })).toHaveLength(1));
  it("monta o endereço em uma linha", () => {
    expect(montarEndereco({ logradouro: "Rua A", numero: "10", complemento: "Sala 2", bairro: "Centro", municipio: "Campinas", uf: "SP" }))
      .toBe("Rua A, 10 - Sala 2 - Centro - Campinas/SP");
    expect(montarEndereco({ logradouro: null })).toBeNull();
  });
});
