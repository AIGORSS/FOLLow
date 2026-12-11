import { describe, expect, it } from "vitest";
import { filtrarCarros, haQuanto, itensAtencao, mesmoFiltro, porEtapa, type CarroPainel } from "./painel";

const agora = new Date("2026-12-04T15:00:00Z").getTime();
const horasAtras = (h: number) => new Date(agora - h * 3600_000).toISOString();

const carro = (p: Partial<CarroPainel> & { id: string }): CarroPainel => ({
  numero: 1, status: "em_execucao", placa: "ABC1D23", veiculo: "VW Gol", cliente: "Maria Souza",
  previsao: null, atrasado: false, ...p,
});

describe("filtros do painel", () => {
  const carros = [
    carro({ id: "a", status: "aguardando_aprovacao" }),
    carro({ id: "b", status: "em_execucao", atrasado: true }),
    carro({ id: "c", status: "controle_qualidade" }),
    carro({ id: "d", status: "pronto" }),
  ];
  it("separa por grupo e por etapa", () => {
    expect(filtrarCarros(carros, { tipo: "todos" })).toHaveLength(4);
    expect(filtrarCarros(carros, { tipo: "aguardando" }).map((c) => c.id)).toEqual(["a"]);
    expect(filtrarCarros(carros, { tipo: "servico" }).map((c) => c.id)).toEqual(["b", "c"]);
    expect(filtrarCarros(carros, { tipo: "prontos" }).map((c) => c.id)).toEqual(["d"]);
    expect(filtrarCarros(carros, { tipo: "atrasados" }).map((c) => c.id)).toEqual(["b"]);
    expect(filtrarCarros(carros, { tipo: "status", status: "controle_qualidade" }).map((c) => c.id)).toEqual(["c"]);
  });
  it("compara filtros", () => {
    expect(mesmoFiltro({ tipo: "status", status: "pronto" }, { tipo: "status", status: "pronto" })).toBe(true);
    expect(mesmoFiltro({ tipo: "status", status: "pronto" }, { tipo: "status", status: "recebido" })).toBe(false);
    expect(mesmoFiltro(null, { tipo: "todos" })).toBe(false);
  });
  it("conta por etapa na ordem do pátio", () => {
    const e = porEtapa(carros);
    expect(e[0]).toMatchObject({ status: "recebido", quantidade: 0 });
    expect(e.find((x) => x.status === "pronto")?.quantidade).toBe(1);
    expect(e).toHaveLength(7);
  });
});

describe("haQuanto", () => {
  it("formata minutos, horas e dias", () => {
    expect(haQuanto(horasAtras(0.5), agora)).toBe("há 30 min");
    expect(haQuanto(horasAtras(5), agora)).toBe("há 5 h");
    expect(haQuanto(horasAtras(30), agora)).toBe("há 1 dia");
    expect(haQuanto(horasAtras(72), agora)).toBe("há 3 dias");
  });
});

describe("itensAtencao", () => {
  const extra = { previsaoIso: null, mecanicoId: "m1", telefone: "11999998888" };
  const base = {
    linkWhats: (tel: string | null, texto: string) => (tel ? `https://wa.me/55${tel}?text=${encodeURIComponent(texto)}` : null),
    origem: "https://autosyn.vercel.app",
    oficina: "Oficina Exemplo",
    agora,
  };

  it("monta a fila com os motivos e mensagens", () => {
    const itens = itensAtencao({
      ...base,
      carros: [
        { ...carro({ id: "atr", status: "em_execucao", previsao: "03/12 18:00" }), ...extra, previsaoIso: horasAtras(21) },
        { ...carro({ id: "orc", status: "aguardando_aprovacao" }), ...extra },
        { ...carro({ id: "pro", status: "pronto" }), ...extra },
        { ...carro({ id: "pec", status: "aguardando_pecas" }), ...extra },
        { ...carro({ id: "sem", status: "controle_qualidade" }), ...extra, mecanicoId: null },
      ],
      orcamentosEnviados: [{ atendimentoId: "orc", enviadoEm: horasAtras(50), token: "tok" }],
      pecasPendentes: [{ id: "p1", atendimentoId: "pec", descricao: "Filtro de óleo" }],
      prontoDesde: new Map([["pro", horasAtras(26)]]),
    });
    expect(itens.map((i) => i.motivo)).toEqual(["atrasado", "orcamento", "pronto", "pecas", "sem_responsavel"]);
    expect(itens[0].texto).toBe("Previsão era 03/12 18:00 · atrasado há 21 h");
    expect(itens[1].texto).toBe("Orçamento enviado há 2 dias, sem resposta");
    expect(decodeURIComponent(itens[1].whatsapp!)).toContain("https://autosyn.vercel.app/o/tok");
    expect(decodeURIComponent(itens[2].whatsapp!)).toContain("Olá, Maria! Seu VW Gol · ABC1D23 está pronto");
    expect(itens[3].pecas).toEqual([{ id: "p1", descricao: "Filtro de óleo" }]);
  });

  it("ignora o que ainda está no prazo", () => {
    const itens = itensAtencao({
      ...base,
      carros: [
        { ...carro({ id: "orc", status: "aguardando_aprovacao" }), ...extra },
        { ...carro({ id: "pro", status: "pronto" }), ...extra, previsaoIso: horasAtras(5) },
        { ...carro({ id: "ok", status: "em_execucao" }), ...extra, previsaoIso: new Date(agora + 3600_000).toISOString() },
      ],
      orcamentosEnviados: [{ atendimentoId: "orc", enviadoEm: horasAtras(3), token: "tok" }],
      pecasPendentes: [],
      prontoDesde: new Map([["pro", horasAtras(2)]]),
    });
    expect(itens).toEqual([]);
  });
});
