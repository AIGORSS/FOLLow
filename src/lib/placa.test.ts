import { describe, expect, it } from "vitest";
import { anoDaFipe, capitalizar, dadosDaConsulta, normalizarTexto } from "./placa";

describe("capitalizar", () => {
  it("deixa nomes legíveis e mantém siglas", () => {
    expect(capitalizar("TOYOTA")).toBe("Toyota");
    expect(capitalizar("PRATA  METALICO")).toBe("Prata Metalico");
    expect(capitalizar("VW")).toBe("VW");
    expect(capitalizar(null)).toBe("");
  });
});

describe("anoDaFipe", () => {
  it("lê o ano do nome da FIPE", () => {
    expect(anoDaFipe("2013 Flex")).toBe(2013);
    expect(anoDaFipe("32000 Diesel")).toBeNull();
  });
});

describe("normalizarTexto", () => {
  it("ignora acentos e maiúsculas", () => {
    expect(normalizarTexto(" Citroën ")).toBe("citroen");
  });
});

describe("dadosDaConsulta", () => {
  it("prefere a versão FIPE e o ano do modelo", () => {
    expect(dadosDaConsulta({
      brand: "TOYOTA", model: "ETIOS XS15", version: "ETIOS X 1.3 Flex 16V 5p Mec.",
      manufacture_year: 2012, model_year: 2013, color: "PRATA", theft: false,
    })).toEqual({ marca: "Toyota", modelo: "ETIOS X 1.3 Flex 16V 5p Mec.", ano: "2013", cor: "Prata", roubo: false });
  });
  it("usa o que houver quando faltam dados", () => {
    expect(dadosDaConsulta({
      brand: "FIAT", model: "UNO", version: null, manufacture_year: 2010, model_year: null, color: null, theft: true,
    })).toEqual({ marca: "Fiat", modelo: "UNO", ano: "2010", cor: "", roubo: true });
  });
});
