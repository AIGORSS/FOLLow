import { describe, expect, it } from "vitest";
import { conflitos, diaDe, diaPorExtenso, esquemaAgendamento, horaDe, limitesDoDia, mensagemAgendamento, naoChegou, precisaLembrete, semanaDe } from "./agenda";
import { esquemaAgendaOnline, esquemaPedidoOnline, LINK_AGENDA_VALIDO, mensagemRecusa, sugerirLinkAgenda } from "./agenda";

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

describe("agenda online", () => {
  it("sugere o link a partir do nome", () => {
    expect(sugerirLinkAgenda("Auto Center São José")).toBe("auto-center-sao-jose");
    expect(sugerirLinkAgenda("  AB  ")).toBe("oficina-ab");
    expect(LINK_AGENDA_VALIDO.test(sugerirLinkAgenda("Mecânica do Zé & Filhos Ltda. — Unidade Centro Norte"))).toBe(true);
  });

  const base = {
    agenda_online: "on", agenda_link: "Auto-Sol", agenda_dias: "1,2,3,4,5,6", agenda_abre: "08:00", agenda_fecha: "18:00",
    agenda_sabado_fecha: "12:00", agenda_pausa_inicio: "12:00", agenda_pausa_fim: "13:00", agenda_intervalo_min: "60",
    agenda_vagas: "2", agenda_antecedencia_horas: "2", agenda_janela_dias: "30", agenda_tipos: "Revisão\n\nVistoria\nRevisão", agenda_aviso: "",
  };

  it("lê os ajustes da agenda online", () => {
    const r = esquemaAgendaOnline.parse(base);
    expect(r).toMatchObject({ agenda_online: true, agenda_link: "auto-sol", agenda_dias: [1, 2, 3, 4, 5, 6], agenda_vagas: 2, agenda_tipos: ["Revisão", "Vistoria"], agenda_aviso: null });
    expect(esquemaAgendaOnline.parse({ ...base, agenda_online: undefined, agenda_sabado_fecha: "", agenda_pausa_inicio: "", agenda_pausa_fim: "" }))
      .toMatchObject({ agenda_online: false, agenda_sabado_fecha: null, agenda_pausa_inicio: null });
  });

  it("recusa ajustes incoerentes", () => {
    const erro = (v: Record<string, string>) => esquemaAgendaOnline.safeParse({ ...base, ...v }).error?.issues[0]?.path[0];
    expect(erro({ agenda_fecha: "07:00" })).toBe("agenda_fecha");
    expect(erro({ agenda_pausa_fim: "" })).toBe("agenda_pausa_fim");
    expect(erro({ agenda_dias: "" })).toBe("agenda_dias");
    expect(erro({ agenda_link: "a" })).toBe("agenda_link");
    expect(erro({ agenda_tipos: "  " })).toBe("agenda_tipos");
  });

  it("valida o pedido do cliente", () => {
    const pedido = {
      link: "auto-sol", tipo: "Revisão", inicio: "2026-12-15T13:00:00+00:00", nome: " Maria ", telefone: "(11) 97777-6666",
      placa: "abc-1d23", veiculo: "", observacoes: "", aceite: "on",
    };
    expect(esquemaPedidoOnline.parse(pedido)).toMatchObject({ nome: "Maria", telefone: "11977776666", placa: "ABC1D23", veiculo: null });
    expect(esquemaPedidoOnline.safeParse({ ...pedido, aceite: undefined }).success).toBe(false);
    expect(esquemaPedidoOnline.safeParse({ ...pedido, inicio: "" }).success).toBe(false);
  });

  it("monta a resposta de recusa com o link da agenda", () => {
    const m = mensagemRecusa({ nome: "Maria Souza", inicio: "2026-12-15T13:00:00Z" }, "Auto Sol", "agenda cheia", "https://x/agendar/auto-sol");
    expect(m).toContain("Olá, Maria!");
    expect(m).toContain("às 10:00): agenda cheia");
    expect(m).toContain("https://x/agendar/auto-sol");
  });
});
