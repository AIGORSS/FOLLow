import { describe, expect, it } from "vitest";
import { extrairKm, extrairPlacas } from "./leitura";

describe("placa lida da foto", () => {
  it("acha placa Mercosul e antiga, com espaço ou hífen", () => {
    expect(extrairPlacas("BRASIL\nABC1D23")[0]).toBe("ABC1D23");
    expect(extrairPlacas("ABC-1234")[0]).toBe("ABC1234");
    expect(extrairPlacas("  qwe 9a87 ")[0]).toBe("QWE9A87");
  });
  it("corrige letras e números trocados pela posição", () => {
    expect(extrairPlacas("A8C1O23")[0]).toBe("ABC1023");
    expect(extrairPlacas("0PL5B21")[0]).toBe("OPL5B21");
    expect(extrairPlacas("RIO2A1S")[0]).toBe("RIO2A15");
  });
  it("prefere o trecho isolado e ignora texto sem placa", () => {
    expect(extrairPlacas("MERCOSUL BRASIL")).toEqual([]);
    expect(extrairPlacas("")).toEqual([]);
    expect(extrairPlacas("XX\nFJK7C42\nSAO PAULO")[0]).toBe("FJK7C42");
  });
});

describe("km lido do painel", () => {
  it("acha o hodômetro e ignora hora, temperatura e parcial", () => {
    expect(extrairKm("10:45  23°C\nTRIP 123.4\n052300 km")[0]).toBe(52300);
    expect(extrairKm("ODO 128.450 KM")[0]).toBe(128450);
  });
  it("prefere valor igual ou pouco acima do km anterior", () => {
    expect(extrairKm("1250  48210  9", 48000)[0]).toBe(48210);
    expect(extrairKm("88123  48210", 48000)[0]).toBe(48210);
  });
  it("corrige O e I lidos no lugar de 0 e 1", () => {
    expect(extrairKm("O52I00 km")[0]).toBe(52100);
  });
  it("sem números retorna vazio", () => {
    expect(extrairKm("P R N D")).toEqual([]);
  });
});
