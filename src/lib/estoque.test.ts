import { describe, expect, it } from "vitest";
import { abaixoDoMinimo, esquemaMovimento, mensagemPedido, quantidade, sugestaoReposicao, variacao } from "./estoque";

const id = "11111111-1111-4111-8111-111111111111";

describe("estoque", () => {
  it("abaixo do mínimo só quando há mínimo definido", () => {
    expect(abaixoDoMinimo({ estoque_atual: 2, estoque_minimo: 2 })).toBe(true);
    expect(abaixoDoMinimo({ estoque_atual: 3, estoque_minimo: 2 })).toBe(false);
    expect(abaixoDoMinimo({ estoque_atual: 0, estoque_minimo: 0 })).toBe(false);
    expect(abaixoDoMinimo({ estoque_atual: -1, estoque_minimo: 1 })).toBe(true);
  });

  it("sugere repor até o dobro do mínimo", () => {
    expect(sugestaoReposicao({ estoque_atual: 1, estoque_minimo: 4 })).toBe(7);
    expect(sugestaoReposicao({ estoque_atual: -2, estoque_minimo: 2 })).toBe(4);
    expect(sugestaoReposicao({ estoque_atual: 5, estoque_minimo: 2 })).toBe(1);
  });

  it("formata quantidade", () => {
    expect(quantidade(3)).toBe("3");
    expect(quantidade(2.5)).toBe("2,5");
  });

  it("monta a mensagem do pedido", () => {
    const m = mensagemPedido("Auto Peças Sul", "Oficina do Zé", [
      { descricao: "Filtro de óleo", codigo: "PH5949", marca: "Fram", quantidade: 4 },
      { descricao: "Pastilha", quantidade: 1 },
    ]);
    expect(m).toContain("Olá, Auto Peças Sul! Aqui é da Oficina do Zé.");
    expect(m).toContain("• 4× Filtro de óleo (cód. PH5949 · Fram)");
    expect(m).toContain("• 1× Pastilha\n");
  });

  it("valida o formulário e calcula a variação", () => {
    const ok = esquemaMovimento.parse({ peca_id: id, tipo: "entrada", quantidade: "2,5", custo_unitario: "R$ 10,00" });
    expect(ok).toMatchObject({ quantidade: 2.5, custo_unitario: 10, fornecedor_id: null, observacao: null });
    expect(esquemaMovimento.safeParse({ peca_id: id, tipo: "saida", quantidade: "0" }).success).toBe(false);
    expect(esquemaMovimento.safeParse({ peca_id: id, tipo: "ajuste", quantidade: "0" }).success).toBe(true);
    expect(esquemaMovimento.safeParse({ peca_id: id, tipo: "ajuste", quantidade: "-1" }).success).toBe(false);
    expect(variacao("entrada", 3, 10)).toBe(3);
    expect(variacao("saida", 3, 10)).toBe(-3);
    expect(variacao("ajuste", 7, 10)).toBe(-3);
    expect(variacao("ajuste", 10, 10)).toBeNull();
  });
});
