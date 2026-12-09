import { describe, expect, it } from "vitest";
import { abaixoDoMinimo, esquemaMovimento, itensPedido, mensagemPedido, quantidade, sugestaoReposicao, variacao } from "./estoque";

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

describe("itensPedido", () => {
  const peca = (id: string, estoque_atual: number, estoque_minimo: number) =>
    ({ id, descricao: `Peça ${id}`, codigo: null, marca: null, custo: 10, estoque_atual, estoque_minimo });

  it("abaixo do mínimo, sem OS: igual à reposição", () => {
    expect(itensPedido([peca("a", 1, 4)], [])).toEqual([
      { id: "a", descricao: "Peça a", codigo: null, marca: null, saldo: 1, minimo: 4, sugestao: 7, paraOs: 0, numerosOs: [] },
    ]);
  });

  it("peça sem mínimo entra só quando falta para as OS", () => {
    const pedidas = [{ pecaId: "b", quantidade: 2, numero: 12 }, { pecaId: "b", quantidade: 1, numero: 9 }];
    const [item] = itensPedido([peca("b", 1, 0)], pedidas);
    expect(item.sugestao).toBe(2);
    expect(item.paraOs).toBe(3);
    expect(item.numerosOs).toEqual([9, 12]);
    expect(itensPedido([peca("b", 3, 0)], pedidas)).toEqual([]);
  });

  it("com mínimo e OS: cobre as OS e volta a 2× o mínimo", () => {
    const [item] = itensPedido([peca("c", 2, 2)], [{ pecaId: "c", quantidade: 4, numero: 3 }]);
    expect(item.sugestao).toBe(6); // 4 para a OS − 2 no saldo + 4 (2× mínimo)
  });

  it("saldo negativo conta como zero", () => {
    const [item] = itensPedido([peca("d", -1, 0)], [{ pecaId: "d", quantidade: 2, numero: 1 }]);
    expect(item.sugestao).toBe(2);
  });
});
