import { describe, expect, it } from "vitest";
import { avisoAgenda, avisoComentario, avisoCronometro, avisoDesconto, avisoExcecao, avisoOrcamento, avisoSemChecklistSaida, contarNaoLidos, haQuanto, ordenarAvisos, percentualDesconto } from "./avisos-app";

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
    const comentado = avisoComentario({ ...base, texto: "Ana assinou o check-list de entrada pelo link enviado ao celular. Comentário do cliente: “O risco já existia”" });
    expect(comentado.titulo).toBe("Check-list assinado com comentário");
    expect(comentado.texto).toContain("Ana: “O risco já existia”");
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

describe("exceções para o dono", () => {
  const atend = { numero: 7, veiculos: { placa: "ABC1D23" } };
  it("percentual de desconto soma itens e desconto geral sobre o valor cheio", () => {
    const itens = [{ quantidade: 2, preco_unitario: 100, desconto: 20 }, { quantidade: 1, preco_unitario: 300, desconto: 0 }];
    expect(percentualDesconto(30, itens)).toBe(10); // (20 + 30) / 500
    expect(percentualDesconto(0, [])).toBe(0);
    expect(percentualDesconto(5, [{ quantidade: 3, preco_unitario: 10, desconto: 0 }])).toBe(16.7);
  });
  it("monta os avisos", () => {
    expect(avisoDesconto({ id: "o1", atendimento_id: "a1", enviado_em: "2026-12-07T10:00:00Z", pct: 22.5, limite: 15, atendimentos: atend }))
      .toMatchObject({ tipo: "excecao", titulo: "Orçamento com 22,5% de desconto", texto: "Nº 7 · ABC1D23 · acima do limite de 15%" });
    expect(avisoExcecao({ id: "x1", atendimento_id: "a1", tipo: "entrega_com_pendencia", justificativa: "Cliente precisou do carro", created_at: "2026-12-07T10:00:00Z", autor: "Ana Lima", atendimentos: atend }).titulo)
      .toBe("Entrega com tarefa pendente · por Ana");
    expect(avisoSemChecklistSaida({ id: "a1", entregue_em: "2026-12-07T10:00:00Z", numero: 7, veiculos: { placa: "ABC1D23" } }).titulo)
      .toBe("Entregue sem check-list de saída");
    const c = avisoCronometro({ id: "p1", inicio: "2026-12-07T08:00:00Z", mecanico: "Igor Souza", atendimento_id: "a1", atendimentos: atend });
    expect(c.quando).toBe("2026-12-07T18:00:00.000Z");
    expect(c.titulo).toBe("Cronômetro ligado há mais de 10 h · Igor");
  });
});
