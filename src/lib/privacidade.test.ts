import { describe, expect, it } from "vitest";
import { avisoCurto, canalPrivacidade, lerPrazos, meses } from "./privacidade";

describe("privacidade", () => {
  it("lê os prazos dentro dos limites", () => {
    expect(lerPrazos({ retencao_midia_meses: "24", validade_links_dias: "90", anonimizar_inativos_anos: "0" }))
      .toEqual({ prazos: { retencao_midia_meses: 24, validade_links_dias: 90, anonimizar_inativos_anos: 0 }, erros: {} });
    const { erros } = lerPrazos({ retencao_midia_meses: "0", validade_links_dias: "10", anonimizar_inativos_anos: "x" });
    expect(Object.keys(erros).sort()).toEqual(["anonimizar_inativos_anos", "retencao_midia_meses", "validade_links_dias"]);
    expect(erros.validade_links_dias).toBe("Use um número de 30 a 3650");
  });

  it("escreve os prazos por extenso", () => {
    expect(meses(12)).toBe("1 ano");
    expect(meses(24)).toBe("2 anos");
    expect(meses(1)).toBe("1 mês");
    expect(meses(18)).toBe("18 meses");
    expect(avisoCurto("Auto Sol", 12)).toContain("guardados por 1 ano após a entrega");
  });

  it("escolhe o canal do titular", () => {
    expect(canalPrivacidade({ contato: " privacidade@x.com ", email: "a@x.com" })).toBe("privacidade@x.com");
    expect(canalPrivacidade({ contato: "", email: null, telefone: "11999990000" })).toBe("11999990000");
    expect(canalPrivacidade({})).toBeNull();
  });
});
