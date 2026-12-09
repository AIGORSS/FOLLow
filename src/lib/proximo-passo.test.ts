import { describe, expect, it } from "vitest";
import { proximoPasso, type SituacaoAtendimento } from "./proximo-passo";

const base: SituacaoAtendimento = {
  id: "a1", status: "recebido", editor: true, checklist: "assinado", orcamentos: [],
  tarefasServico: { total: 0, abertas: 0 }, pecasPendentes: 0, saldo: 0, checklistSaida: "nenhum", temResponsavel: false,
};
const p = (s: Partial<SituacaoAtendimento>) => proximoPasso({ ...base, ...s });

describe("proximoPasso", () => {
  it("check-list em rascunho vem primeiro", () => {
    expect(p({ checklist: "rascunho" })?.href).toBe("/atendimentos/a1/checklist");
  });
  it("check-list enviado ao cliente só alerta: o fluxo segue", () => {
    expect(p({ checklist: "aguardando", status: "em_diagnostico" })).toMatchObject({ titulo: "Montar o orçamento" });
  });
  it("sem orçamento pede para montar", () => {
    expect(p({ status: "em_diagnostico" })).toMatchObject({ titulo: "Montar o orçamento", aba: "orcamento" });
  });
  it("orçamento em rascunho leva ao orçamento", () => {
    expect(p({ orcamentos: [{ id: "o1", status: "rascunho" }] })?.href).toBe("/atendimentos/a1/orcamento/o1");
  });
  it("orçamento enviado é espera", () => {
    expect(p({ status: "aguardando_aprovacao", orcamentos: [{ id: "o1", status: "enviado" }] })?.tom).toBe("espera");
  });
  it("peças pendentes viram alerta", () => {
    expect(p({ status: "aguardando_pecas", orcamentos: [{ id: "o1", status: "aprovado" }], pecasPendentes: 2 })?.titulo).toBe("Receber 2 peças");
  });
  it("serviço mostra progresso e pede responsável", () => {
    const r = p({ status: "em_execucao", orcamentos: [{ id: "o1", status: "aprovado" }], tarefasServico: { total: 4, abertas: 3 } });
    expect(r).toMatchObject({ titulo: "Definir o mecânico responsável", detalhe: "1 de 4 tarefas feitas." });
  });
  it("pronto: pagamento, depois check-list de saída, depois entrega", () => {
    const pronto = { status: "pronto" as const, orcamentos: [{ id: "o1", status: "aprovado" as const }] };
    expect(p({ ...pronto, saldo: 150 })?.titulo).toBe("Receber o pagamento");
    expect(p({ ...pronto })?.titulo).toBe("Fazer o check-list de saída");
    expect(p({ ...pronto, checklistSaida: "assinado" })?.titulo).toBe("Entregar o veículo");
  });
  it("mecânico não recebe ações de balcão", () => {
    expect(p({ editor: false, status: "pronto", saldo: 100 })?.titulo).toBe("Pronto para retirada");
    expect(p({ editor: false, orcamentos: [{ id: "o1", status: "rascunho" }] })).toBeNull();
  });
  it("entregue e cancelado", () => {
    expect(p({ status: "entregue" })?.tom).toBe("feito");
    expect(p({ status: "cancelado" })?.titulo).toBe("Atendimento cancelado");
    expect(p({ status: "entregue", encerrada: true })?.titulo).toBe("OS encerrada");
  });
  it("entregue com saldo: receber antes de encerrar", () => {
    expect(p({ status: "entregue", saldo: 80 })).toMatchObject({ titulo: "Receber o saldo", aba: "entrega", tom: "alerta" });
    expect(p({ status: "entregue", saldo: 80, editor: false })?.titulo).toBe("Veículo entregue");
  });
  it("controle de qualidade: revisão final obrigatória vem antes de mudar a etapa", () => {
    const cq = { status: "controle_qualidade" as const, orcamentos: [{ id: "o1", status: "aprovado" as const }] };
    expect(p({ ...cq, revisaoObrigatoria: true })).toMatchObject({ titulo: "Fazer a revisão final", aba: "entrega" });
    expect(p({ ...cq, revisaoObrigatoria: true, checklistSaida: "assinado" })?.etapa).toBe(true);
    expect(p({ ...cq, revisaoObrigatoria: false })?.etapa).toBe(true);
  });
  it("sugestão de serviço adicional pede orçamento (balcão), mas não com orçamento enviado", () => {
    expect(p({ status: "em_execucao", orcamentos: [{ id: "o1", status: "aprovado" }], sugestoesPendentes: 1 }))
      .toMatchObject({ titulo: "Orçar o serviço adicional sugerido", aba: "orcamento", tom: "alerta" });
    expect(p({ sugestoesPendentes: 2, orcamentos: [{ id: "o1", status: "enviado" }] })?.titulo).toBe("Aguardando o cliente aprovar o orçamento");
    expect(p({ status: "em_execucao", editor: false, sugestoesPendentes: 1, tarefasServico: { total: 1, abertas: 1 } })?.titulo).toBe("Serviço em andamento");
  });
  it("orçamento recusado: nova versão ou devolver sem cobrança", () => {
    expect(p({ status: "aguardando_aprovacao", orcamentos: [{ id: "o1", status: "recusado" }] }))
      .toMatchObject({ titulo: "Orçamento recusado", aba: "orcamento" });
    expect(p({ status: "pronto", orcamentos: [{ id: "o1", status: "recusado" }] }))
      .toMatchObject({ titulo: "Devolver o veículo", aba: "entrega" });
  });
  it("achados do diagnóstico (sem aprovação) levam ao orçamento", () => {
    expect(p({ status: "em_diagnostico", sugestoesPendentes: 3 })).toMatchObject({ titulo: "Orçar os achados do diagnóstico", aba: "orcamento" });
  });
});
