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
  });
});
