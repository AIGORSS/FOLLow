import { describe, expect, it } from "vitest";
import { conflitos, diaDe, diaPorExtenso, esquemaAgendamento, horaDe, limitesDoDia, mensagemAgendamento, naoChegou, precisaLembrete, semanaDe } from "./agenda";

describe("agenda", () => {
  it("converte para o horário de Brasília", () => {
    expect(diaDe("2026-12-05T02:30:00Z")).toBe("2026-12-04");
    expect(horaDe("2026-12-05T13:30:00Z")).toBe("10:30");
  });

  it("semana de segunda a domingo", () => {
    expect(semanaDe("2026-12-04")).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(semanaDe("2026-12-06")[0]).toBe("2026-11-30");
  });

  it("limites do dia em UTC", () => {
    expect(limitesDoDia("2026-12-04")).toEqual({ de: "2026-12-04T03:00:00.000Z", ate: "2026-12-05T03:00:00.000Z" });
  });

  it("nomes relativos", () => {
    expect(diaPorExtenso("2026-12-04", "2026-12-04")).toBe("Hoje");
    expect(diaPorExtenso("2026-12-05", "2026-12-04")).toBe("Amanhã");
  });

  it("marca conflito só no mesmo mecânico e em horários sobrepostos", () => {
    const base = { status: "agendado" as const, duracao_min: 60 };
    const r = conflitos([
      { ...base, id: "a", inicio: "2026-12-04T12:00:00Z", mecanico_id: "m1" },
      { ...base, id: "b", inicio: "2026-12-04T12:30:00Z", mecanico_id: "m1" },
      { ...base, id: "c", inicio: "2026-12-04T12:30:00Z", mecanico_id: "m2" },
      { ...base, id: "d", inicio: "2026-12-04T13:00:00Z", mecanico_id: "m1" },
      { ...base, id: "e", inicio: "2026-12-04T12:00:00Z", mecanico_id: "m1", status: "cancelado" },
    ]);
    expect([...r].sort()).toEqual(["a", "b", "d"]);
  });

  it("lembrete para amanhã ainda não enviado", () => {
    const agora = new Date("2026-12-04T15:00:00Z");
    const a = { status: "agendado" as const, lembrete_enviado_em: null, telefone: "11999990000" };
    expect(precisaLembrete({ ...a, inicio: "2026-12-05T12:00:00Z" }, agora)).toBe(true);
    expect(precisaLembrete({ ...a, inicio: "2026-12-07T12:00:00Z" }, agora)).toBe(false);
    expect(precisaLembrete({ ...a, inicio: "2026-12-05T12:00:00Z", lembrete_enviado_em: "x" }, agora)).toBe(false);
    expect(precisaLembrete({ ...a, inicio: "2026-12-04T12:00:00Z" }, agora)).toBe(false);
  });

  it("mensagens de confirmação e lembrete", () => {
    const m = mensagemAgendamento({ nome: "Carlos Souza", inicio: "2026-12-05T12:00:00Z", servico: "Revisão", placa: "ABC1D23" }, "Oficina X", "https://x/ag/1", "confirmacao");
    expect(m).toContain("Olá, Carlos!");
    expect(m).toContain("às 09:00");
    expect(m).toContain("https://x/ag/1");
    expect(mensagemAgendamento({ nome: "Ana", inicio: "2026-12-05T12:00:00Z", servico: "Revisão", placa: null }, "O", "L", "lembrete")).toContain("lembrar");
  });

  it("valida o formulário", () => {
    const ok = esquemaAgendamento.safeParse({ nome: "Ana", telefone: "(11) 98888-7777", placa: "abc-1d23", servico: "Revisão", data: "2026-12-05", hora: "09:00", duracao_min: "60" });
    expect(ok.success && ok.data).toMatchObject({ telefone: "11988887777", placa: "ABC1D23", inicio: "2026-12-05T12:00:00.000Z" });
    expect(esquemaAgendamento.safeParse({ nome: "", servico: "x", data: "2026-12-05", hora: "09:00", duracao_min: 60 }).success).toBe(false);
    expect(esquemaAgendamento.safeParse({ nome: "A", servico: "x", placa: "12", data: "2026-12-05", hora: "09:00", duracao_min: 60 }).success).toBe(false);
  });
});

describe("naoChegou", () => {
  const agora = new Date("2026-12-04T15:00:00Z"); // 12h em Brasília
  const a = { status: "agendado" as const, inicio: "2026-12-04T12:00:00Z", atendimento_id: null };
  it("passou mais de 1 h do horário de hoje e o carro não chegou", () => {
    expect(naoChegou(a, agora)).toBe(true);
    expect(naoChegou({ ...a, status: "confirmado" }, agora)).toBe(true);
  });
  it("dentro da tolerância, já chegou, cancelado ou de outro dia: não", () => {
    expect(naoChegou({ ...a, inicio: "2026-12-04T14:30:00Z" }, agora)).toBe(false);
    expect(naoChegou({ ...a, atendimento_id: "x" }, agora)).toBe(false);
    expect(naoChegou({ ...a, status: "cancelado" }, agora)).toBe(false);
    expect(naoChegou({ ...a, status: "faltou" }, agora)).toBe(false);
    expect(naoChegou({ ...a, inicio: "2026-12-03T12:00:00Z" }, agora)).toBe(false);
  });
});
