import { describe, expect, it } from "vitest";
import {
  esquemaDadosOrcamento, lerDecimal, mensagemCotacao, precoComMargem, totaisOrcamento, totalItem, totalSelecionado,
  type ItemOrcamento,
} from "./orcamento";

const item = (p: Partial<ItemOrcamento>): ItemOrcamento => ({
  tipo: "servico", descricao: "X", servico_id: null, peca_id: null, quantidade: 1, custo_unitario: null,
  preco_unitario: 0, desconto: 0, prioridade: "recomendado", fornecedor_id: null, prazo_dias: null, cotacoes: [], ...p,
});

const itens = [
  item({ descricao: "Troca de pastilhas", preco_unitario: 150 }),
  item({ tipo: "peca", descricao: "Pastilha", quantidade: 2, preco_unitario: 130, desconto: 20 }),
  item({ descricao: "Alinhamento", preco_unitario: 80 }),
];

describe("cálculos do orçamento", () => {
  it("total do item com quantidade e desconto", () => {
    expect(totalItem({ quantidade: 2, preco_unitario: 130, desconto: 20 })).toBe(240);
    expect(totalItem({ quantidade: 3, preco_unitario: 0.1, desconto: 0 })).toBe(0.3);
  });

  it("totais por tipo e desconto geral (igual ao banco)", () => {
    expect(totaisOrcamento(itens, 10)).toEqual({ servicos: 230, pecas: 240, subtotal: 470, desconto: 10, total: 460 });
  });

  it("total selecionado aplica desconto proporcional", () => {
    expect(totalSelecionado(itens, [true, true, true], 10)).toBe(460);
    expect(totalSelecionado(itens, [true, true, false], 10)).toBe(381.7);
    expect(totalSelecionado(itens, [false, false, false], 10)).toBe(0);
  });

  it("preço com margem", () => {
    expect(precoComMargem(100, 30)).toBe(130);
    expect(precoComMargem(33.33, 35)).toBe(45);
  });
});

describe("lerDecimal", () => {
  it.each([
    ["1.234,56", 1234.56], ["1234,5", 1234.5], ["1234.56", 1234.56], ["R$ 10", 10], ["1.000", 1000], ["0,99", 0.99],
  ])("%s → %d", (t, v) => expect(lerDecimal(t)).toBe(v));
  it.each(["", "abc", "1,2,3", null])("%s → null", (t) => expect(lerDecimal(t)).toBeNull());
});

describe("validação do orçamento", () => {
  const dados = { desconto: 10, observacoes: "", validade: "2026-12-10", itens };
  it("aceita orçamento válido", () => expect(esquemaDadosOrcamento.safeParse(dados).success).toBe(true));
  it("rejeita desconto geral maior que o subtotal", () =>
    expect(esquemaDadosOrcamento.safeParse({ ...dados, desconto: 500 }).success).toBe(false));
  it("rejeita desconto de item maior que o item", () =>
    expect(esquemaDadosOrcamento.safeParse({ ...dados, itens: [item({ preco_unitario: 10, desconto: 11 })] }).success).toBe(false));
  it("rejeita item sem descrição", () =>
    expect(esquemaDadosOrcamento.safeParse({ ...dados, desconto: 0, itens: [item({ descricao: " " })] }).success).toBe(false));
});

it("mensagem de cotação para fornecedor", () => {
  expect(mensagemCotacao({ descricao: "Pastilha dianteira", quantidade: 2 }, "VW Gol 2015", "Oficina X"))
    .toBe("Olá! Aqui é da Oficina X. Poderia me passar preço e prazo de: 2× Pastilha dianteira (veículo: VW Gol 2015)? Obrigado!");
});
