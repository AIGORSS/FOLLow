import { describe, expect, it } from "vitest";
import { avisoAgenda, avisoComentario, avisoOrcamento, contarNaoLidos, haQuanto, ordenarAvisos } from "./avisos-app";

const atend = { numero: 12, veiculos: { placa: "ABC1D23" } };

describe("avisos do sininho", () => {
  it("descreve a resposta do orçamento", () => {
    const a = avisoOrcamento({
      id: "o1", atendimento_id: "a1", status: "aprovado_parcial", respondido_em: "2026-12-07T10:00:00Z", resposta_nome: "Maria Silva", atendimentos: atend,
    });
    expect(a.titulo).toBe("Maria Silva aprovou parte do orçamento");
    expect(a.texto).toContain("Nº 12 · ABC1D23");
    expect(a.href).toBe("/atendimentos/a1?aba=orcamento");
    expect(avisoOrcamento({ id: "o2", atendimento_id: "a1", status: "recusado", respondido_em: "x", resposta_nome: null, atendimentos: null }).titulo)
      .toBe("Cliente recusou o orçamento");
  });

  it("reconhece pedido de peça e assinatura nos comentários", () => {
    const base = { id: "e1", atendimento_id: "a1", created_at: "2026-12-07T10:00:00Z", autor: "João Pedro", atendimentos: atend };
    const peca = avisoComentario({ ...base, texto: "Pedido de peça: pastilha" });
    expect(peca.tipo).toBe("peca");
    expect(peca.href).toContain("aba=servico");
    expect(avisoComentario({ ...base, texto: "Ana assinou o check-list de entrada pelo link enviado ao celular." }).tipo).toBe("assinatura");
    const c = avisoComentario({ ...base, texto: "Barulho continua" });
    expect(c.titulo).toBe("Comentário de João");
    expect(c.texto.length).toBeLessThan(160);
  });

  it("mostra o horário confirmado no fuso de Brasília", () => {
    const a = avisoAgenda({ id: "g1", nome: "Carlos Souza", inicio: "2026-12-08T12:00:00Z", servico: "Revisão", confirmado_em: "2026-12-07T10:00:00Z" });
    expect(a.titulo).toBe("Carlos confirmou o horário");
    expect(a.texto).toContain("09:00");
    expect(a.href).toBe("/agenda?dia=2026-12-08");
  });

  it("ordena, remove repetidos e conta não lidos", () => {
    const mk = (id: string, quando: string) => ({ id, tipo: "comentario" as const, quando, titulo: "", texto: "", href: "" });
    const lista = ordenarAvisos([mk("a", "2026-12-01"), mk("b", "2026-12-03"), mk("a", "2026-12-01"), mk("c", "2026-12-02")]);
    expect(lista.map((a) => a.id)).toEqual(["b", "c", "a"]);
    expect(contarNaoLidos(lista, null)).toBe(3);
    expect(contarNaoLidos(lista, "2026-12-02")).toBe(1);
  });

  it("diz há quanto tempo", () => {
    const agora = new Date("2026-12-07T12:00:00Z").getTime();
    expect(haQuanto("2026-12-07T11:59:40Z", agora)).toBe("agora");
    expect(haQuanto("2026-12-07T11:30:00Z", agora)).toBe("há 30 min");
    expect(haQuanto("2026-12-07T07:00:00Z", agora)).toBe("há 5 h");
    expect(haQuanto("2026-12-06T10:00:00Z", agora)).toBe("ontem");
    expect(haQuanto("2026-12-03T10:00:00Z", agora)).toBe("há 4 dias");
  });
});
