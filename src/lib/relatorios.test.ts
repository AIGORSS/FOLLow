import { describe, expect, it } from "vitest";
import { duracaoHoras, hojeBrasilia, intervalo, pct, periodoAnterior, serieDiaria, variacao } from "./relatorios";

describe("períodos", () => {
  it("usa o dia de Brasília (UTC−3)", () => {
    expect(hojeBrasilia(new Date("2026-12-03T02:00:00Z"))).toBe("2026-12-02");
    expect(hojeBrasilia(new Date("2026-12-03T03:00:00Z"))).toBe("2026-12-03");
  });

  it("calcula os intervalos inclusive", () => {
    expect(intervalo("7d", "2026-12-02")).toEqual({ chave: "7d", inicio: "2026-11-26", fim: "2026-12-02" });
    expect(intervalo(undefined, "2026-12-02")).toEqual({ chave: "30d", inicio: "2026-11-03", fim: "2026-12-02" });
    expect(intervalo("lixo", "2026-12-02").chave).toBe("30d");
    expect(intervalo("mes", "2026-12-02")).toEqual({ chave: "mes", inicio: "2026-12-01", fim: "2026-12-02" });
  });

  it("mês passado vira o ano em janeiro e respeita fevereiro", () => {
    expect(intervalo("mes-anterior", "2027-01-15")).toEqual({ chave: "mes-anterior", inicio: "2026-12-01", fim: "2026-12-31" });
    expect(intervalo("mes-anterior", "2028-03-10")).toEqual({ chave: "mes-anterior", inicio: "2028-02-01", fim: "2028-02-29" });
  });
});

describe("série e formatos", () => {
  it("preenche dias sem movimento com zero", () => {
    expect(serieDiaria("2026-11-29", "2026-12-01", [{ dia: "2026-11-30", valor: 50 }])).toEqual([
      { dia: "2026-11-29", valor: 0 },
      { dia: "2026-11-30", valor: 50 },
      { dia: "2026-12-01", valor: 0 },
    ]);
  });

  it("percentual sem base é nulo", () => {
    expect(pct(1, 3)).toBe(33);
    expect(pct(0, 0)).toBeNull();
  });

  it("formata permanência", () => {
    expect(duracaoHoras(null)).toBe("—");
    expect(duracaoHoras(0.2)).toBe("1 h");
    expect(duracaoHoras(5.4)).toBe("5 h");
    expect(duracaoHoras(24)).toBe("1 dia");
    expect(duracaoHoras(54)).toBe("2 dias e 6 h");
  });
});

describe("periodoAnterior e variacao", () => {
  it("7 e 30 dias voltam o mesmo número de dias", () => {
    expect(periodoAnterior(intervalo("7d", "2026-12-10"))).toEqual({ inicio: "2026-11-27", fim: "2026-12-03" });
    expect(periodoAnterior(intervalo("30d", "2026-12-10"))).toEqual({ inicio: "2026-10-12", fim: "2026-11-10" });
  });
  it("este mês compara com os mesmos dias do mês passado", () => {
    expect(periodoAnterior(intervalo("mes", "2026-03-31"))).toEqual({ inicio: "2026-02-01", fim: "2026-02-28" });
    expect(periodoAnterior(intervalo("mes", "2026-01-10"))).toEqual({ inicio: "2025-12-01", fim: "2025-12-10" });
  });
  it("mês passado compara com o retrasado", () => {
    expect(periodoAnterior(intervalo("mes-anterior", "2026-03-15"))).toEqual({ inicio: "2026-01-01", fim: "2026-01-31" });
  });
  it("variação", () => {
    expect(variacao(120, 100)).toBe(20);
    expect(variacao(50, 100)).toBe(-50);
    expect(variacao(10, 0)).toBeNull();
  });
});
