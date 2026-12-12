import { describe, expect, it } from "vitest";
import {
  situacaoFinanceira, financeiroRegularizado,
  esquemaDespesa, fluxoDeCaixa, linhasDespesa, porCategoria, saldoAtendimento, situacaoDespesa, somarMeses, valorPorExtenso,
} from "./financeiro";

describe("financeiro", () => {
  it("situação da despesa", () => {
    expect(situacaoDespesa({ pago_em: "2026-12-01", vencimento: "2026-11-01" }, "2026-12-04")).toBe("paga");
    expect(situacaoDespesa({ pago_em: null, vencimento: "2026-12-03" }, "2026-12-04")).toBe("vencida");
    expect(situacaoDespesa({ pago_em: null, vencimento: "2026-12-04" }, "2026-12-04")).toBe("hoje");
    expect(situacaoDespesa({ pago_em: null, vencimento: "2026-12-05" }, "2026-12-04")).toBe("a_vencer");
  });

  it("soma meses respeitando o fim do mês", () => {
    expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMeses("2026-12-10", 2)).toBe("2027-02-10");
    expect(somarMeses("2026-05-15", 0)).toBe("2026-05-15");
  });

  it("fluxo de caixa", () => {
    const f = fluxoDeCaixa(
      [{ dia: "2026-12-02", valor: 100.1 }, { dia: "2026-12-01", valor: 50 }, { dia: "2026-12-02", valor: 0.2 }],
      [{ dia: "2026-12-02", valor: 30 }, { dia: "2026-12-03", valor: 200 }],
    );
    expect(f.dias).toEqual([
      { dia: "2026-12-01", entradas: 50, saidas: 0, saldo: 50, acumulado: 50 },
      { dia: "2026-12-02", entradas: 100.3, saidas: 30, saldo: 70.3, acumulado: 120.3 },
      { dia: "2026-12-03", entradas: 0, saidas: 200, saldo: -200, acumulado: -79.7 },
    ]);
    expect(f).toMatchObject({ entradas: 150.3, saidas: 230, resultado: -79.7 });
  });

  it("saldo do atendimento e categorias", () => {
    expect(saldoAtendimento(
      [{ status: "aprovado", total_aprovado: 500 }, { status: "recusado", total_aprovado: 0 }, { status: "aprovado_parcial", total_aprovado: 120.5 }],
      [{ valor: 300 }],
    )).toBe(320.5);
    expect(porCategoria([{ categoria: "aluguel", valor: 100 }, { categoria: "pecas", valor: 300 }, { categoria: "aluguel", valor: 50 }]))
      .toEqual([{ categoria: "pecas", valor: 300 }, { categoria: "aluguel", valor: 150 }]);
  });

  it("valor por extenso", () => {
    expect(valorPorExtenso(1)).toBe("um real");
    expect(valorPorExtenso(0.01)).toBe("um centavo");
    expect(valorPorExtenso(100)).toBe("cem reais");
    expect(valorPorExtenso(101.5)).toBe("cento e um reais e cinquenta centavos");
    expect(valorPorExtenso(1234.56)).toBe("mil duzentos e trinta e quatro reais e cinquenta e seis centavos");
    expect(valorPorExtenso(2050)).toBe("dois mil e cinquenta reais");
    expect(valorPorExtenso(1100)).toBe("mil e cem reais");
    expect(valorPorExtenso(21000)).toBe("vinte e um mil reais");
    expect(valorPorExtenso(1_000_000)).toBe("um milhão de reais");
    expect(valorPorExtenso(1_500_000)).toBe("um milhão e quinhentos mil reais");
    expect(valorPorExtenso(0)).toBe("zero real");
  });

  it("valida e repete a despesa", () => {
    const r = esquemaDespesa.safeParse({ descricao: " Aluguel ", categoria: "aluguel", valor: "2.500,00", vencimento: "2026-01-31", paga: "on", forma: "pix", repetir: "3" });
    expect(r.success).toBe(true);
    const linhas = linhasDespesa(r.data!, "2026-01-30");
    expect(linhas.map((l) => [l.descricao, l.vencimento, l.pago_em, l.forma])).toEqual([
      ["Aluguel (1/3)", "2026-01-31", "2026-01-30", "pix"],
      ["Aluguel (2/3)", "2026-02-28", null, null],
      ["Aluguel (3/3)", "2026-03-31", null, null],
    ]);
    expect(linhas[0].valor).toBe(2500);
    expect(esquemaDespesa.safeParse({ descricao: "X", categoria: "outros", valor: "0", vencimento: "2026-01-01" }).success).toBe(false);
    expect(esquemaDespesa.safeParse({ descricao: "X", categoria: "outros", valor: "10", vencimento: "2026-01-01", repetir: "13" }).success).toBe(false);
  });
  it("situação financeira do atendimento", () => {
    expect(situacaoFinanceira(0, 0, false)).toBe("sem_valor");
    expect(situacaoFinanceira(140, 0, false)).toBe("em_aberto");
    expect(situacaoFinanceira(140, 40, false)).toBe("parcial");
    expect(situacaoFinanceira(140, 40, true)).toBe("credito_autorizado");
    expect(situacaoFinanceira(140, 139.999, false)).toBe("quitado");
    expect(situacaoFinanceira(140, 200, false)).toBe("quitado");
    expect(situacaoFinanceira(0.1 + 0.2, 0.3, false)).toBe("quitado");
    expect(financeiroRegularizado("parcial")).toBe(false);
    expect(financeiroRegularizado("credito_autorizado")).toBe(true);
  });
});

describe("caixaDiaADia", () => {
  it("preenche dias vazios e repete o acumulado", async () => {
    const { caixaDiaADia, fluxoDeCaixa } = await import("./financeiro");
    const f = fluxoDeCaixa([{ dia: "2026-12-02", valor: 100 }], [{ dia: "2026-12-04", valor: 30 }]);
    expect(caixaDiaADia(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"], f.dias)).toEqual([
      { dia: "2026-12-01", entradas: 0, saidas: 0, acumulado: 0 },
      { dia: "2026-12-02", entradas: 100, saidas: 0, acumulado: 100 },
      { dia: "2026-12-03", entradas: 0, saidas: 0, acumulado: 100 },
      { dia: "2026-12-04", entradas: 0, saidas: 30, acumulado: 70 },
    ]);
  });
});
