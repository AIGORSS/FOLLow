import { describe, expect, it } from "vitest";
import { temPendencias, textoResumo, type ResumoDiario } from "./resumo-diario";

const vazio: ResumoDiario = {
  oficina: "Auto Sol",
  dia: "2026-12-09",
  atrasados: [],
  orcamentosParados: [],
  prontosAguardando: [],
  agendaHoje: [],
  faltasOntem: 0,
  lembretesAmanha: 0,
  pecasPedir: 0,
  faltamParaOs: 0,
  contas: { quantidade: 0, valor: 0 },
  posVenda: { pesquisa: 0, revisao: 0, garantia: 0, pendencia: 0 },
  excecoes: [],
  recebidoOntem: 0,
};

describe("resumo diário", () => {
  it("sem pendências não envia", () => {
    expect(temPendencias(vazio)).toBe(false);
    expect(temPendencias({ ...vazio, contas: { quantidade: 1, valor: 100 } })).toBe(true);
    expect(temPendencias({ ...vazio, excecoes: ["x"] })).toBe(true);
  });

  it("monta assunto e texto só com o que existe", () => {
    const r: ResumoDiario = {
      ...vazio,
      atrasados: [{ numero: 12, placa: "ABC1D23", veiculo: "Fiat Uno", detalhe: "previsão 08/12 17:00" }],
      orcamentosParados: [
        { numero: 3, placa: "XYZ9A88", veiculo: null, detalhe: "enviado há 2 dias" },
        { numero: 4, placa: "QWE1R23", veiculo: "VW Gol", detalhe: "enviado há 1 dia" },
      ],
      agendaHoje: [{ hora: "08:30", nome: "João", servico: "Revisão" }],
      pecasPedir: 3,
      faltamParaOs: 1,
      contas: { quantidade: 2, valor: 1500 },
      posVenda: { pesquisa: 2, revisao: 0, garantia: 1, pendencia: 0 },
      excecoes: ["Nº 9 · entrega com tarefa pendente (Ana)"],
      recebidoOntem: 2350.5,
    };
    const { assunto, texto } = textoResumo(r, "https://fol-low.vercel.app/");
    expect(assunto).toBe("Resumo do dia · Auto Sol · 1 atrasado, 2 orçamentos parados, 1 horário hoje");
    expect(texto).toContain("quarta-feira, 09/12");
    expect(texto).toContain("Carros atrasados (1)\n• Nº 12 — Fiat Uno · ABC1D23 (previsão 08/12 17:00)");
    expect(texto).toContain("• Nº 3 — XYZ9A88 (enviado há 2 dias)");
    expect(texto).toContain("• 08:30 — João: Revisão");
    expect(texto).toContain("• 3 peças para pedir ao fornecedor (1 para OS em aberto)");
    expect(texto).toMatch(/2 contas vencidas ou vencendo hoje: R\$\s1\.500,00/);
    expect(texto).toContain("Pós-venda: 2 avaliações a pedir · 1 garantia vencendo");
    expect(texto).toContain("Fora do padrão (últimas 24 h)\n• Nº 9 · entrega com tarefa pendente (Ana)");
    expect(texto).toMatch(/Recebido ontem: R\$\s2\.350,50/);
    expect(texto).not.toContain("Prontos aguardando retirada");
    expect(texto).not.toContain("faltou");
  });

  it("limita a lista de carros", () => {
    const carros = Array.from({ length: 11 }, (_, i) => ({ numero: i + 1, placa: "ABC1D23", veiculo: null, detalhe: "" }));
    const { texto } = textoResumo({ ...vazio, atrasados: carros }, "x");
    expect(texto).toContain("Carros atrasados (11)");
    expect(texto).toContain("• e mais 3");
    expect(texto).not.toContain("Nº 9 —");
  });
});
