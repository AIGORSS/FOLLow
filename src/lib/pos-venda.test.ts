import { describe, expect, it } from "vitest";
import { calcularNps, dataBR, detalheContato, diasEntre, janelas, listaTexto, mensagemGarantia, mensagemPendencia, mensagemPesquisa, mensagemRevisao, voltouDepois, emailRevisao } from "./pos-venda";

const base = { cliente: "Carlos Mendes", oficina: "Oficina do Zé", veiculo: "VW Gol", placa: "ABC1D23" };

describe("pós-venda", () => {
  it("calcula o NPS", () => {
    expect(calcularNps([10, 9, 8, 6, 3])).toEqual({ total: 5, media: 7.2, nps: 0, promotores: 2, neutros: 1, detratores: 2 });
    expect(calcularNps([10, 10])).toMatchObject({ nps: 100, media: 10 });
    expect(calcularNps([])).toMatchObject({ total: 0, nps: 0, media: 0 });
  });

  it("datas", () => {
    expect(dataBR("2026-12-04")).toBe("04/12/2026");
    expect(diasEntre("2026-12-04", "2026-12-11")).toBe(7);
    expect(diasEntre("2026-12-04", "2026-12-01")).toBe(-3);
    expect(janelas("2026-12-04")).toEqual({
      pesquisaDesde: "2026-11-04", pesquisaAntesDe: "2026-12-03", revisaoDe: "2026-10-20", revisaoAte: "2026-12-19", garantiaAte: "2026-12-11",
      pendenciaDe: "2026-06-07", pendenciaAte: "2026-11-27",
    });
  });

  it("mensagem da pesquisa", () => {
    const m = mensagemPesquisa({ ...base, link: "https://x/a/tok#avaliacao" });
    expect(m).toContain("Olá, Carlos! Aqui é da Oficina do Zé.");
    expect(m).toContain("VW Gol (ABC1D23)");
    expect(m).toContain("https://x/a/tok#avaliacao");
  });

  it("mensagem da revisão", () => {
    const m = mensagemRevisao({ ...base, data: "2027-06-04", km: 55000, hoje: "2026-12-04" });
    expect(m).toContain("revisão do VW Gol (ABC1D23): em 04/06/2027 ou aos 55.000 km, o que vier primeiro.");
    expect(mensagemRevisao({ ...base, veiculo: null, data: "2026-11-01", km: null, hoje: "2026-12-04" }))
      .toContain("seu veículo (ABC1D23): prevista para 01/11/2026");
  });

  it("mensagem da garantia", () => {
    expect(mensagemGarantia({ ...base, ate: "2026-12-09", hoje: "2026-12-04" })).toContain("vence em 5 dias (09/12/2026)");
    expect(mensagemGarantia({ ...base, ate: "2026-12-05", hoje: "2026-12-04" })).toContain("vence amanhã");
    expect(mensagemGarantia({ ...base, ate: "2026-12-04", hoje: "2026-12-04" })).toContain("vence hoje");
  });

  it("veículo que voltou depois da entrega", () => {
    expect(voltouDepois("2026-06-01T10:00:00Z", ["2026-05-01T10:00:00Z"])).toBe(false);
    expect(voltouDepois("2026-06-01T10:00:00Z", ["2026-05-01T10:00:00Z", "2026-07-01T10:00:00Z"])).toBe(true);
  });
  it("mensagem e detalhe do serviço que ficou para depois", () => {
    const m = mensagemPendencia({ cliente: "Ana Souza", oficina: "Oficina X", veiculo: "Gol", placa: "ABC1D23", itens: ["Alinhamento", "Troca de pastilhas", "Bieletas"] });
    expect(m).toContain("Olá, Ana!");
    expect(m).toContain("Alinhamento, Troca de pastilhas e Bieletas");
    expect(detalheContato({ tipo: "pendencia", data: "2026-12-01", km: null, itens: ["Alinhamento"] }, "2026-12-09")).toBe("Pediu para lembrar: Alinhamento");
    expect(listaTexto([])).toBe("");
  });
  it("lembrete de revisão com link da agenda online e e-mail automático", () => {
    const m = mensagemRevisao({ ...base, data: "2026-12-20", km: null, hoje: "2026-12-10", agenda: "https://x.test/agendar/ze" });
    expect(m).toContain("escolha o dia e a hora por aqui: https://x.test/agendar/ze");
    const e = emailRevisao({ ...base, data: "2026-12-20", km: 50000, hoje: "2026-12-10", telefone: "(11) 99999-0000" });
    expect(e.assunto).toBe("Hora da revisão do VW Gol · Oficina do Zé");
    expect(e.texto).toContain("em 20/12/2026 ou aos 50.000 km");
    expect(e.texto).toContain("(11) 99999-0000");
    expect(e.texto).not.toContain("agendar");
  });
});
