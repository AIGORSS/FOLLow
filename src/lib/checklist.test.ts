import { describe, expect, it } from "vitest";
import {
  agruparFotos, agruparPorCategoria, esquemaDadosChecklist, itensDoModelo, itensModeloParaTexto,
  legendaFoto, posicoesFaltando, resumoItens, rotuloSituacao, textoMarcaDagua, textoParaItensModelo,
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
    expect(resumoItens(itens)).toEqual({ total: 3, ok: 1, atencao: 0, avaria: 1, ausente: 0, pendente: 1 });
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

describe("check-list digital", () => {
  const base = { km: 1000, combustivel: 50, itens: [], avarias: [], objetos: "", observacoes: null };
  it("aceita Atenção, avaria 'faltando' com id e pertences; pertences padrão []", () => {
    expect(esquemaDadosChecklist.parse(base).pertences).toEqual([]);
    const r = esquemaDadosChecklist.safeParse({
      ...base,
      itens: [{ categoria: "Pneus", item: "Dianteiro", situacao: "atencao", orcado: true }],
      avarias: [{ id: "abc123", x: 10, y: 10, tipo: "faltando", descricao: "Calota" }],
      pertences: [{ id: "p1", descricao: "Cadeirinha", devolvido: null }],
    });
    expect(r.success).toBe(true);
  });
  it("rejeita pertence sem descrição e id inválido", () => {
    expect(esquemaDadosChecklist.safeParse({ ...base, pertences: [{ id: "p1", descricao: " " }] }).success).toBe(false);
    expect(esquemaDadosChecklist.safeParse({ ...base, pertences: [{ id: "P-1!", descricao: "x" }] }).success).toBe(false);
  });
  it("rótulo de situação: avaria aparece como Problema", () => {
    expect(rotuloSituacao("avaria")).toBe("Problema");
    expect(rotuloSituacao("atencao")).toBe("Atenção");
    expect(rotuloSituacao(null)).toBe("—");
  });
  it("posições obrigatórias faltando", () => {
    const faltam = posicoesFaltando(["slot:frente", "slot:traseira", "avaria:x", null]);
    expect(faltam.map((p) => p.id)).toEqual(["lateral_esquerda", "lateral_direita", "painel"]);
  });
  it("agrupa fotos por vínculo e gera legendas", () => {
    const fotos = [
      { referencia: "slot:frente" }, { referencia: "avaria:a1" }, { referencia: "avaria:a1" },
      { referencia: "item:2" }, { referencia: "pertence:p1" }, { referencia: null },
    ];
    const g = agruparFotos(fotos);
    expect(g.posicao.get("frente")).toHaveLength(1);
    expect(g.avaria.get("a1")).toHaveLength(2);
    expect(g.item.get("2")).toHaveLength(1);
    expect(g.pertence.get("p1")).toHaveLength(1);
    expect(g.avulsas).toHaveLength(1);
    const dados = {
      itens: [{ item: "a" }, { item: "b" }, { item: "Freios" }],
      avarias: [{ id: "z" }, { id: "a1" }],
      pertences: [{ id: "p1", descricao: "Óculos" }],
    };
    expect(legendaFoto("slot:painel", dados)).toBe("Painel (km e combustível)");
    expect(legendaFoto("avaria:a1", dados)).toBe("Avaria 2");
    expect(legendaFoto("item:2", dados)).toBe("Freios");
    expect(legendaFoto("pertence:p1", dados)).toBe("Óculos");
    expect(legendaFoto(null, dados)).toBeNull();
  });
  it("marca d'água com data/hora de Brasília e placa", () => {
    expect(textoMarcaDagua(new Date("2026-12-07T17:05:00Z"), "ABC1D23")).toBe("07/12/2026 14:05 · ABC1D23");
    expect(textoMarcaDagua(new Date("2026-12-07T17:05:00Z"), null)).toBe("07/12/2026 14:05");
  });
});
