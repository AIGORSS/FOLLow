import { describe, expect, it } from "vitest";
import { assuntoAviso, htmlAviso, linkWhatsAppMensagem, mensagemAviso, type DadosAviso } from "./notificacoes";

const base: DadosAviso = {
  status: "pronto",
  cliente: "Maria Aparecida Souza",
  veiculo: "VW Gol",
  placa: "BRA-2E19",
  oficina: "Oficina do Zé",
  oficinaTelefone: "(11) 3333-4444",
  link: "https://follow.app/a/abc",
};

describe("mensagemAviso", () => {
  it("cumprimenta pelo primeiro nome e inclui o link de acompanhamento", () => {
    const m = mensagemAviso(base);
    expect(m.startsWith("Olá, Maria!")).toBe(true);
    expect(m).toContain("VW Gol · BRA-2E19 está pronto para retirada");
    expect(m).toContain("https://follow.app/a/abc");
    expect(m.endsWith("Oficina do Zé · (11) 3333-4444")).toBe(true);
  });

  it("informa a previsão ao iniciar o serviço (horário de Brasília)", () => {
    const m = mensagemAviso({ ...base, status: "em_execucao", previsao: "2030-01-10T20:00:00Z" });
    expect(m).toContain("foi iniciado");
    expect(m).toContain("10/01/2030, 17:00");
  });

  it("na entrega agradece, mostra a garantia e não manda link", () => {
    const m = mensagemAviso({ ...base, status: "entregue", garantiaAte: "2027-03-02" });
    expect(m).toContain("Obrigado por confiar na Oficina do Zé");
    expect(m).toContain("garantia do serviço vale até 02/03/2027");
    expect(m).not.toContain("https://");
  });

  it("funciona sem telefone da oficina", () => {
    expect(mensagemAviso({ ...base, oficinaTelefone: null }).endsWith("Oficina do Zé")).toBe(true);
  });
});

describe("assunto, link e HTML", () => {
  it("assunto identifica a placa e a etapa", () => {
    expect(assuntoAviso(base)).toBe("Oficina do Zé: BRA-2E19 — está pronto para retirada");
  });

  it("codifica a mensagem no link do WhatsApp", () => {
    expect(linkWhatsAppMensagem("https://wa.me/5511999998888", "Olá & tchau\nok")).toBe(
      "https://wa.me/5511999998888?text=Ol%C3%A1%20%26%20tchau%0Aok",
    );
  });

  it("escapa HTML e transforma URLs em links", () => {
    const h = htmlAviso("Olá <b>Zé</b>\n\nVeja https://x.com/a/1");
    expect(h).toContain("Olá &lt;b&gt;Zé&lt;/b&gt;");
    expect(h).toContain('<a href="https://x.com/a/1">https://x.com/a/1</a>');
    expect(h).not.toContain("<b>");
  });
});
