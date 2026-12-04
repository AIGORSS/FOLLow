import { describe, expect, it } from "vitest";
import { contraste, escurecer, identidadeCor } from "./cores";

describe("cores", () => {
  it("contraste", () => {
    expect(Math.round(contraste("#000000", "#ffffff"))).toBe(21);
    expect(contraste("#ffffff", "#ffffff")).toBe(1);
  });
  it("escurecer", () => {
    expect(escurecer("#ffffff", 0.5)).toBe("#808080");
  });
  it("cor escura: texto branco e botões na cor", () => {
    expect(identidadeCor("#1D4ED8")).toEqual({ faixa: "#1d4ed8", textoNaFaixa: "#ffffff", botao: "#1d4ed8", botaoEscuro: escurecer("#1d4ed8", 0.15) });
  });
  it("cor clara: texto escuro e botões no padrão", () => {
    const r = identidadeCor("#fde047");
    expect(r.textoNaFaixa).toBe("#0f172a");
    expect(r.botao).toBe("#ea580c");
  });
  it("sem cor ou inválida usa o padrão", () => {
    expect(identidadeCor(null).faixa).toBe("#ea580c");
    expect(identidadeCor("vermelho").faixa).toBe("#ea580c");
  });
});
