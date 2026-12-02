import { describe, expect, it } from "vitest";
import {
  atrasado, destinosStatus, duracao, etapaCliente, isoParaLocal, localParaIso, progressoTarefas, relogio, segundosAtuais,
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
