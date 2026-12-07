import { describe, expect, it } from "vitest";
import { rotuloBox, semCaixaAlta } from "./texto";

describe("rotuloBox", () => {
  it("não repete a palavra Box", () => {
    expect(rotuloBox("5")).toBe("Box 5");
    expect(rotuloBox("Box 5")).toBe("Box 5");
    expect(rotuloBox("BOX-2")).toBe("Box 2");
    expect(rotuloBox(" ")).toBe("");
    expect(rotuloBox(null)).toBe("");
  });
});

describe("semCaixaAlta", () => {
  it("converte títulos em maiúsculas", () => {
    expect(semCaixaAlta("VOLKSWAGEN GOL")).toBe("Volkswagen Gol");
    expect(semCaixaAlta("FIAT UNO 1.0 6V")).toBe("Fiat Uno 1.0 6V");
    expect(semCaixaAlta("JOÃO DA SILVA")).toBe("João da Silva");
  });
  it("converte frases", () => {
    expect(semCaixaAlta("TROCA OLEO E FILTRO", "frase")).toBe("Troca oleo e filtro");
  });
  it("mantém o que já tem minúsculas ou é sigla curta", () => {
    expect(semCaixaAlta("Fiat argo 1.0")).toBe("Fiat argo 1.0");
    expect(semCaixaAlta("ABS")).toBe("ABS");
    expect(semCaixaAlta("")).toBe("");
  });
});
