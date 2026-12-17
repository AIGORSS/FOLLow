import { describe, expect, it } from "vitest";
import { permissoesDe, rotasSemPermissao } from "./permissoes";

describe("permissoesDe", () => {
  it("administrador pode tudo, mesmo com colunas desligadas", () => {
    expect(permissoesDe({ papel: "admin", pode_ver_financeiro: false, pode_excluir_lancamentos: false }))
      .toEqual({ financeiro: true, indicadores: true, precos: true, excluir: true });
  });

  it("mecânico não tem nenhuma, mesmo com colunas ligadas", () => {
    expect(permissoesDe({ papel: "mecanico", pode_ver_financeiro: true, pode_excluir_lancamentos: true }))
      .toEqual({ financeiro: false, indicadores: false, precos: false, excluir: false });
  });

  it("atendente segue as colunas e usa o padrão quando faltam", () => {
    expect(permissoesDe({ papel: "atendente" }))
      .toEqual({ financeiro: true, indicadores: true, precos: true, excluir: false });
    expect(permissoesDe({ papel: "atendente", pode_ver_financeiro: false, pode_editar_precos: false, pode_excluir_lancamentos: true }))
      .toEqual({ financeiro: false, indicadores: true, precos: false, excluir: true });
  });
});

describe("rotasSemPermissao", () => {
  it("esconde financeiro e indicadores conforme a permissão", () => {
    expect(rotasSemPermissao({ financeiro: true, indicadores: true, precos: true, excluir: true })).toEqual([]);
    expect(rotasSemPermissao({ financeiro: false, indicadores: false, precos: true, excluir: true }))
      .toEqual(["/financeiro", "/relatorios"]);
  });
});
