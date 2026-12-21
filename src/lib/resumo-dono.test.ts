import { describe, expect, it } from "vitest";
import { diaCurtoExtenso, pctMeta, textoResumoDono, variacao, type ResumoDono } from "./resumo-dono";

const base: ResumoDono = {
  oficina: "Auto Center Modelo", dia: "2026-12-21",
  recebidoHoje: 1300, recebidoOntem: 1000, recebidoMes: 15000, meta: 30000,
  entraram: 3, aprovados: { quantidade: 2, valor: 2350 }, entregues: 1,
  patio: { total: 7, atrasados: 1, prontos: 0 }, pendencias: 5,
};

describe("variacao", () => {
  it("compara com ontem", () => {
    expect(variacao(1300, 1000)).toEqual({ texto: "+30% que ontem", tom: "sobe" });
    expect(variacao(500, 1000)).toEqual({ texto: "−50% que ontem", tom: "desce" });
    expect(variacao(1000, 1000)).toEqual({ texto: "igual a ontem", tom: "igual" });
  });
  it("ontem sem recebimento", () => {
    expect(variacao(200, 0)).toEqual({ texto: "ontem: nada", tom: "sobe" });
    expect(variacao(0, 0)).toBeNull();
  });
});

describe("pctMeta", () => {
  it("calcula a parte da meta", () => {
    expect(pctMeta(15000, 30000)).toBe(50);
    expect(pctMeta(100, null)).toBeNull();
    expect(pctMeta(100, 0)).toBeNull();
  });
});

describe("textoResumoDono", () => {
  it("monta o texto para o WhatsApp", () => {
    const t = textoResumoDono(base);
    expect(t).toContain("*Resumo de hoje · Auto Center Modelo*");
    expect(t).toContain("segunda, 21/12");
    expect(t).toMatch(/Recebido hoje: R\$\s1\.300,00 \(ontem: R\$\s1\.000,00\)/);
    expect(t).toMatch(/de R\$\s30\.000,00 \(50%\)/);
    expect(t).toContain("3 carros entraram · 2 orçamentos aprovados");
    expect(t).toContain("1 entregue");
    expect(t).toContain("Pátio: 7 carros, 1 atrasado, 0 prontos para retirada");
    expect(t).toContain("5 itens pedem ação no painel");
  });
  it("sem meta e sem pendências", () => {
    const t = textoResumoDono({ ...base, meta: null, pendencias: 0, entraram: 1 });
    expect(t).toMatch(/No mês: R\$\s15\.000,00\n/);
    expect(t).toContain("1 carro entrou");
    expect(t).toContain("Nada pendente no painel");
  });
});

it("diaCurtoExtenso", () => {
  expect(diaCurtoExtenso("2026-12-23")).toBe("quarta, 23/12");
  expect(diaCurtoExtenso("2026-12-26")).toBe("sábado, 26/12");
});
