import { describe, expect, it } from "vitest";
import { avisoLicenca, dataBR, mensagemCobranca, prazoTexto, usoPct, usoTexto } from "./licenca";

describe("licença", () => {
  it("descreve o prazo", () => {
    expect(prazoTexto(null)).toBe("sem vencimento");
    expect(prazoTexto(0)).toBe("vence hoje");
    expect(prazoTexto(1)).toBe("vence amanhã");
    expect(prazoTexto(5)).toBe("vence em 5 dias");
    expect(prazoTexto(-1)).toBe("venceu ontem");
    expect(prazoTexto(-4)).toBe("venceu há 4 dias");
  });

  it("formata data sem pular de dia pelo fuso", () => {
    expect(dataBR("2026-12-31")).toBe("31/12/2026");
    expect(dataBR(null)).toBe("—");
  });

  it("mostra uso e limite", () => {
    expect(usoTexto(3, 5)).toBe("3 de 5");
    expect(usoTexto(3, null)).toBe("3 · sem limite");
    expect(usoPct(3, 4)).toBe(75);
    expect(usoPct(9, 4)).toBe(100);
    expect(usoPct(9, null)).toBe(0);
  });

  it("só mostra faixa quando precisa", () => {
    const base = { ate: "2026-12-20", dias: 3, em_teste: false, carencia_ate: "2026-12-25" };
    expect(avisoLicenca({ ...base, estado: "ativa" })).toBeNull();
    expect(avisoLicenca({ ...base, estado: "teste" })).toBeNull();
    expect(avisoLicenca(null)).toBeNull();
    expect(avisoLicenca({ ...base, estado: "vencendo" })).toEqual({ grave: false, texto: "Sua licença vence em 3 dias (20/12/2026). Renove para não parar." });
    expect(avisoLicenca({ ...base, estado: "vencendo", em_teste: true })?.texto).toContain("período de teste");
    expect(avisoLicenca({ ...base, estado: "carencia" })?.texto).toContain("até 25/12/2026");
    expect(avisoLicenca({ ...base, estado: "somente_leitura" })?.grave).toBe(true);
  });

  it("monta a mensagem de cobrança", () => {
    expect(mensagemCobranca({ nome: "Auto Sol", responsavel: "André Lima", estado: "carencia", ate: "2026-12-10" }))
      .toBe("Olá, André! Aqui é da AutoSyn. A licença da Auto Sol venceu em 10/12/2026. Posso te enviar o Pix para regularizar?");
    expect(mensagemCobranca({ nome: "X", estado: "vencendo", ate: "2026-12-10", em_teste: true })).toContain("período de teste");
  });
});
