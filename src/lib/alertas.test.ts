import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("sem chave"); } }));
import { registrarAlerta, semDadosPessoais } from "./alertas";

describe("semDadosPessoais", () => {
  it("tira e-mails, ids, tokens e números longos", () => {
    const t = semDadosPessoais("falhou para ana@oficina.com.br no link /a/123e4567-e89b-12d3-a456-426614174000 cpf 12345678901 jwt eyJhbGciOi.eyJzdWIi.abc-_1");
    expect(t).toBe("falhou para [e-mail] no link /a/[id] cpf [número] jwt [token]");
  });
  it("mantém o resto", () => {
    expect(semDadosPessoais("Erro em /app/(app)/patio: timeout 30s")).toBe("Erro em /app/(app)/patio: timeout 30s");
  });
});

describe("registrarAlerta", () => {
  it("sem chave do servidor, não lança erro", async () => {
    await expect(registrarAlerta({ tipo: "erro", chave: "x", titulo: "x", detalhe: "x" })).resolves.toBeUndefined();
  });
});
