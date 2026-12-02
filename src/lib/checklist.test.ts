import { describe, expect, it } from "vitest";
import {
  agruparPorCategoria, esquemaDadosChecklist, itensDoModelo, itensModeloParaTexto,
  resumoItens, textoParaItensModelo,
} from "./checklist";

describe("modelo em texto", () => {
  it("lê 'Categoria: item' e herda categoria em linhas sem dois-pontos", () => {
    const itens = textoParaItensModelo("Externo: Capô\nTeto\n\nPneus: Estepe\n  ");
    expect(itens).toEqual([
      { categoria: "Externo", item: "Capô" },
      { categoria: "Externo", item: "Teto" },
      { categoria: "Pneus", item: "Estepe" },
    ]);
  });
  it("ida e volta preserva itens", () => {
    const itens = [{ categoria: "A", item: "x" }, { categoria: "B", item: "y: z" }];
    expect(textoParaItensModelo(itensModeloParaTexto(itens))).toEqual(itens);
  });
});

describe("itens", () => {
  it("agrupa por categoria mantendo índice original", () => {
    const g = agruparPorCategoria([{ categoria: "A" }, { categoria: "B" }, { categoria: "A" }]);
    expect(g.map(([c, l]) => [c, l.map((i) => i.indice)])).toEqual([["A", [0, 2]], ["B", [1]]]);
  });
  it("resume situações", () => {
    const itens = itensDoModelo({ itens: [{ categoria: "A", item: "1" }, { categoria: "A", item: "2" }, { categoria: "A", item: "3" }] });
    itens[0].situacao = "ok";
    itens[1].situacao = "avaria";
    expect(resumoItens(itens)).toEqual({ total: 3, ok: 1, avaria: 1, ausente: 0, pendente: 1 });
  });
});

describe("esquemaDadosChecklist", () => {
  const base = { km: 1000, combustivel: 50, itens: [], avarias: [], objetos: "", observacoes: null };
  it("aceita dados válidos e limpa textos vazios", () => {
    const r = esquemaDadosChecklist.parse(base);
    expect(r.objetos).toBeNull();
  });
  it("rejeita combustível fora da escala e avaria fora do mapa", () => {
    expect(esquemaDadosChecklist.safeParse({ ...base, combustivel: 33 }).success).toBe(false);
    expect(esquemaDadosChecklist.safeParse({ ...base, avarias: [{ x: 120, y: 5, tipo: "risco", descricao: "" }] }).success).toBe(false);
  });
});
