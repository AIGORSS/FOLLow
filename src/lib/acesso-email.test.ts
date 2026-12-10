import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { emailsPlataforma, textoDecisao, textoPedidoAcesso } from "./acesso-email";

afterEach(() => vi.unstubAllEnvs());

describe("acesso por e-mail", () => {
  it("lê vários e-mails da plataforma e ignora inválidos", () => {
    vi.stubEnv("PLATAFORMA_EMAIL", " Dono@Exemplo.com , invalido, outro@x.com.br ");
    expect(emailsPlataforma()).toEqual(["dono@exemplo.com", "outro@x.com.br"]);
  });

  it("monta o pedido com o link da plataforma", () => {
    const { assunto, texto } = textoPedidoAcesso({
      oficina: "Oficina do Zé", nome: "José", email: "ze@x.com", telefone: "81999998888",
      cidade: "Recife/PE", mensagem: "", origem: "https://site.app",
    });
    expect(assunto).toBe("Pedido de acesso: Oficina do Zé (Recife/PE)");
    expect(texto).toContain("https://site.app/plataforma");
    expect(texto).not.toContain("Sobre a oficina");
  });

  it("avisa a liberação com o link de entrar e a recusa com o motivo", () => {
    const base = { oficina: "Oficina do Zé", nome: "José Silva", origem: "https://site.app", motivo: "" };
    expect(textoDecisao({ ...base, liberada: true }).texto).toContain("https://site.app/entrar");
    const r = textoDecisao({ ...base, liberada: false, motivo: "CNPJ não confere" });
    expect(r.texto).toContain("Olá, José!");
    expect(r.texto).toContain("Motivo: CNPJ não confere");
  });
});
