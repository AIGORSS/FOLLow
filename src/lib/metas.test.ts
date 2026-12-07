import { describe, expect, it } from "vitest";
import { inicioDoMes, progressoMeta } from "./metas";
import { primeirosPassos } from "./primeiros-passos";

describe("meta do mês", () => {
  it("calcula percentual, falta e ritmo por dia", () => {
    const p = progressoMeta(15000, 60000, "2026-12-11");
    expect(p.pct).toBe(25);
    expect(p.falta).toBe(45000);
    expect(p.diasRestantes).toBe(21);
    expect(p.porDia).toBeCloseTo(2142.86, 2);
    expect(p.noRitmo).toBe(false); // esperado até dia 11 ≈ 21.290
    expect(p.batida).toBe(false);
  });
  it("meta batida e fevereiro", () => {
    const p = progressoMeta(31000, 30000, "2027-02-28");
    expect(p.batida).toBe(true);
    expect(p.falta).toBe(0);
    expect(p.porDia).toBe(0);
    expect(p.diasRestantes).toBe(1);
    expect(inicioDoMes("2027-02-28")).toBe("2027-02-01");
  });
});

describe("primeiros passos", () => {
  it("marca o que já foi feito", () => {
    const passos = primeirosPassos({ temContato: true, temLogo: false, servicos: 2, pessoas: 1, convites: 1, modelos: 0, atendimentos: 0, temMeta: false });
    expect(passos.filter((p) => p.feito).map((p) => p.id)).toEqual(["dados", "equipe"]);
  });
});
