import { describe, expect, it } from "vitest";
import { CATALOGO_PADRAO, GRUPOS_PADRAO, gruposDisponiveis, rotuloGrupo } from "./diagnostico";

describe("diagnóstico", () => {
  it("catálogo padrão só usa grupos e subgrupos conhecidos, sem nomes repetidos", () => {
    for (const s of CATALOGO_PADRAO) {
      expect(GRUPOS_PADRAO.find((g) => g.nome === s.grupo)?.subgrupos).toContain(s.subgrupo);
    }
    expect(new Set(CATALOGO_PADRAO.map((s) => s.nome)).size).toBe(CATALOGO_PADRAO.length);
  });
  it("junta os grupos da oficina aos padrão", () => {
    const g = gruposDisponiveis([{ grupo: "Suspensão", subgrupo: "Estabilizador" }, { grupo: "Funilaria", subgrupo: null }]);
    expect(g.find((x) => x.nome === "Suspensão")?.subgrupos).toContain("Estabilizador");
    expect(g.find((x) => x.nome === "Funilaria")?.subgrupos).toEqual([]);
  });
  it("rótulo do grupo", () => {
    expect(rotuloGrupo("Freios", "Pastilhas")).toBe("Freios › Pastilhas");
    expect(rotuloGrupo(null)).toBe("Sem grupo");
  });
});
