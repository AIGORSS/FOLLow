import { describe, expect, it } from "vitest";
import {
  atrasado, destinosStatus, duracao, etapaCliente, isoParaLocal, localParaIso, progressoTarefas, relogio, segundosAtuais,
  tempoNaEtapa,
} from "./os";

describe("tempo das tarefas", () => {
  it("soma o cronômetro aberto ao tempo já registrado", () => {
    const agora = Date.parse("2026-12-05T12:00:00Z");
    const abertos = [
      { tarefa_id: "t1", mecanico_id: "m", inicio: "2026-12-05T11:30:00Z" },
      { tarefa_id: "t2", mecanico_id: "m", inicio: "2026-12-05T11:00:00Z" },
    ];
    expect(segundosAtuais({ id: "t1", segundos_trabalhados: 600 }, abertos, agora)).toBe(600 + 1800);
    expect(segundosAtuais({ id: "t3", segundos_trabalhados: 60 }, abertos, agora)).toBe(60);
  });

  it("formata duração e relógio", () => {
    expect(duracao(0)).toBe("0min");
    expect(duracao(125)).toBe("2min");
    expect(duracao(3725)).toBe("1h02");
    expect(relogio(3725)).toBe("01:02:05");
  });

  it("calcula o progresso", () => {
    expect(progressoTarefas([])).toEqual({ concluidas: 0, total: 0, pct: 0 });
    expect(progressoTarefas([{ status: "concluida" }, { status: "pendente" }, { status: "pausada" }])).toEqual({ concluidas: 1, total: 3, pct: 33 });
  });
});

describe("status", () => {
  it("mecânico só move entre peças, execução e qualidade", () => {
    expect(destinosStatus("em_execucao", false)).toEqual(["aguardando_pecas", "controle_qualidade"]);
    expect(destinosStatus("pronto", false)).toEqual([]);
    expect(destinosStatus("pronto", true)).toContain("cancelado");
    expect(destinosStatus("pronto", true)).not.toContain("entregue");
    expect(destinosStatus("entregue", true)).toEqual([]);
  });

  it("detecta atraso só antes de ficar pronto", () => {
    const agora = Date.parse("2026-12-05T12:00:00Z");
    expect(atrasado("2026-12-05T11:00:00Z", "em_execucao", agora)).toBe(true);
    expect(atrasado("2026-12-05T11:00:00Z", "pronto", agora)).toBe(false);
    expect(atrasado("2026-12-05T13:00:00Z", "em_execucao", agora)).toBe(false);
    expect(atrasado(null, "em_execucao", agora)).toBe(false);
  });

  it("agrupa status em etapas para o cliente", () => {
    expect(etapaCliente("recebido")).toBe(0);
    expect(etapaCliente("aguardando_aprovacao")).toBe(1);
    expect(etapaCliente("aguardando_pecas")).toBe(2);
    expect(etapaCliente("entregue")).toBe(5);
    expect(etapaCliente("cancelado")).toBe(-1);
  });
});

describe("datas no horário de Brasília", () => {
  it("converte ida e volta", () => {
    expect(localParaIso("2026-12-05T14:30")).toBe("2026-12-05T17:30:00.000Z");
    expect(isoParaLocal("2026-12-05T17:30:00.000Z")).toBe("2026-12-05T14:30");
    expect(localParaIso("ontem")).toBeNull();
    expect(isoParaLocal(null)).toBe("");
  });
});

describe("tempoNaEtapa", () => {
  const agora = new Date("2026-12-07T12:00:00Z").getTime();
  it("mostra minutos, horas e dias", () => {
    expect(tempoNaEtapa("2026-12-07T11:45:00Z", "recebido", agora)?.texto).toBe("há 15 min");
    expect(tempoNaEtapa("2026-12-07T09:00:00Z", "em_execucao", agora)?.texto).toBe("há 3 h");
    expect(tempoNaEtapa("2026-12-06T10:00:00Z", "em_execucao", agora)?.texto).toBe("há 1 dia");
    expect(tempoNaEtapa("2026-12-04T10:00:00Z", "aguardando_pecas", agora)?.texto).toBe("há 3 dias");
  });
  it("destaca quando passa do limite da etapa", () => {
    expect(tempoNaEtapa("2026-12-07T11:00:00Z", "recebido", agora)?.parado).toBe(false);
    expect(tempoNaEtapa("2026-12-07T09:00:00Z", "recebido", agora)?.parado).toBe(true);
    expect(tempoNaEtapa("2026-12-07T09:00:00Z", "controle_qualidade", agora)?.parado).toBe(false);
    expect(tempoNaEtapa(null, "pronto", agora)).toBeNull();
  });
});
