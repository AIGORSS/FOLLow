import { describe, expect, it } from "vitest";
import {
  MODELOS_PRONTOS, agruparFotos, agruparPorCategoria, compararChecklists, historicoVeiculo, lerMedida, situacaoPorMedida, sugerirModelo, escolherModelo, esquemaDadosChecklist, itensDoModelo, itensModeloParaTexto,
  legendaFoto, posicoesFaltando, regiaoAvaria, resumoItens, rotuloSituacao, textoMarcaDagua, textoParaItensModelo,
} from "./checklist";

describe("modelo em texto", () => {
  it("lê 'Categoria: item' e herda categoria em linhas sem dois-pontos", () => {
    const itens = textoParaItensModelo("Externo: Capô\nTeto\n\nPneus: Estepe\n  ");
    expect(itens).toEqual([
      { categoria: "Externo", item: "Capô" },
      { categoria: "Externo", item: "Teto" },
      { categoria: "Pneus", item: "Estepe" },
    ]);
  });
  it("ida e volta preserva itens", () => {
    const itens = [{ categoria: "A", item: "x" }, { categoria: "B", item: "y: z" }];
    expect(textoParaItensModelo(itensModeloParaTexto(itens))).toEqual(itens);
  });
});

describe("itens", () => {
  it("agrupa por categoria mantendo índice original", () => {
    const g = agruparPorCategoria([{ categoria: "A" }, { categoria: "B" }, { categoria: "A" }]);
    expect(g.map(([c, l]) => [c, l.map((i) => i.indice)])).toEqual([["A", [0, 2]], ["B", [1]]]);
  });
  it("resume situações", () => {
    const itens = itensDoModelo({ itens: [{ categoria: "A", item: "1" }, { categoria: "A", item: "2" }, { categoria: "A", item: "3" }] });
    itens[0].situacao = "ok";
    itens[1].situacao = "avaria";
    expect(resumoItens(itens)).toEqual({ total: 3, ok: 1, atencao: 0, avaria: 1, ausente: 0, pendente: 1 });
  });
});

describe("esquemaDadosChecklist", () => {
  const base = { km: 1000, combustivel: 50, itens: [], avarias: [], objetos: "", observacoes: null };
  it("aceita dados válidos e limpa textos vazios", () => {
    const r = esquemaDadosChecklist.parse(base);
    expect(r.objetos).toBeNull();
  });
  it("rejeita combustível fora da escala e avaria fora do mapa", () => {
    expect(esquemaDadosChecklist.safeParse({ ...base, combustivel: 33 }).success).toBe(false);
    expect(esquemaDadosChecklist.safeParse({ ...base, avarias: [{ x: 120, y: 5, tipo: "risco", descricao: "" }] }).success).toBe(false);
  });
});

describe("check-list digital", () => {
  const base = { km: 1000, combustivel: 50, itens: [], avarias: [], objetos: "", observacoes: null };
  it("aceita Atenção, avaria 'faltando' com id e pertences; pertences padrão []", () => {
    expect(esquemaDadosChecklist.parse(base).pertences).toEqual([]);
    const r = esquemaDadosChecklist.safeParse({
      ...base,
      itens: [{ categoria: "Pneus", item: "Dianteiro", situacao: "atencao", orcado: true }],
      avarias: [{ id: "abc123", x: 10, y: 10, tipo: "faltando", descricao: "Calota" }],
      pertences: [{ id: "p1", descricao: "Cadeirinha", devolvido: null }],
    });
    expect(r.success).toBe(true);
  });
  it("rejeita pertence sem descrição e id inválido", () => {
    expect(esquemaDadosChecklist.safeParse({ ...base, pertences: [{ id: "p1", descricao: " " }] }).success).toBe(false);
    expect(esquemaDadosChecklist.safeParse({ ...base, pertences: [{ id: "P-1!", descricao: "x" }] }).success).toBe(false);
  });
  it("rótulo de situação: avaria aparece como Problema", () => {
    expect(rotuloSituacao("avaria")).toBe("Problema");
    expect(rotuloSituacao("atencao")).toBe("Atenção");
    expect(rotuloSituacao(null)).toBe("—");
  });
  it("posições obrigatórias faltando", () => {
    const faltam = posicoesFaltando(["slot:frente", "slot:traseira", "avaria:x", null]);
    expect(faltam.map((p) => p.id)).toEqual(["lateral_esquerda", "lateral_direita", "painel"]);
  });
  it("agrupa fotos por vínculo e gera legendas", () => {
    const fotos = [
      { referencia: "slot:frente" }, { referencia: "avaria:a1" }, { referencia: "avaria:a1" },
      { referencia: "item:2" }, { referencia: "pertence:p1" }, { referencia: null },
    ];
    const g = agruparFotos(fotos);
    expect(g.posicao.get("frente")).toHaveLength(1);
    expect(g.avaria.get("a1")).toHaveLength(2);
    expect(g.item.get("2")).toHaveLength(1);
    expect(g.pertence.get("p1")).toHaveLength(1);
    expect(g.avulsas).toHaveLength(1);
    const dados = {
      itens: [{ item: "a" }, { item: "b" }, { item: "Freios" }],
      avarias: [{ id: "z" }, { id: "a1" }],
      pertences: [{ id: "p1", descricao: "Óculos" }],
    };
    expect(legendaFoto("slot:painel", dados)).toBe("Painel (km e combustível)");
    expect(legendaFoto("avaria:a1", dados)).toBe("Avaria 2");
    expect(legendaFoto("item:2", dados)).toBe("Freios");
    expect(legendaFoto("pertence:p1", dados)).toBe("Óculos");
    expect(legendaFoto(null, dados)).toBeNull();
  });
  it("marca d'água com data/hora de Brasília e placa", () => {
    expect(textoMarcaDagua(new Date("2026-12-07T17:05:00Z"), "ABC1D23")).toBe("07/12/2026 14:05 · ABC1D23");
    expect(textoMarcaDagua(new Date("2026-12-07T17:05:00Z"), null)).toBe("07/12/2026 14:05");
  });
});

describe("modelos inteligentes", () => {
  it("lê medição com limites no texto do modelo e volta ao texto", () => {
    expect(lerMedida("Dianteiro esquerdo [mm min 1,6 atenção 3]")).toEqual({ item: "Dianteiro esquerdo", medida: { unidade: "mm", min: 1.6, atencao: 3 } });
    expect(lerMedida("Bateria [V]")).toEqual({ item: "Bateria", medida: { unidade: "V" } });
    expect(lerMedida("Item [123]")).toEqual({ item: "Item [123]" });
    const itens = textoParaItensModelo("Pneus: Estepe [mm min 1,6 atencao 3]\nCalibragem");
    expect(itens).toEqual([
      { categoria: "Pneus", item: "Estepe", medida: { unidade: "mm", min: 1.6, atencao: 3 } },
      { categoria: "Pneus", item: "Calibragem" },
    ]);
    expect(itensModeloParaTexto(itens)).toBe("Pneus: Estepe [mm min 1,6 atenção 3]\nPneus: Calibragem");
    expect(itensDoModelo({ itens })[0]).toMatchObject({ medida: { unidade: "mm" }, valor: null, situacao: null });
  });
  it("situação pela medição", () => {
    const m = { unidade: "mm", min: 1.6, atencao: 3 };
    expect(situacaoPorMedida(1.2, m)).toBe("avaria");
    expect(situacaoPorMedida(2.5, m)).toBe("atencao");
    expect(situacaoPorMedida(5, m)).toBe("ok");
    expect(situacaoPorMedida(null, m)).toBeNull();
    expect(situacaoPorMedida(5, { unidade: "mm" })).toBeNull();
  });
  it("todos os modelos prontos têm itens válidos", () => {
    for (const m of MODELOS_PRONTOS) expect(textoParaItensModelo(m.texto).length).toBeGreaterThan(5);
  });
  it("sugere o modelo pelo relato", () => {
    const modelos = [{ id: "1", nome: "Padrão" }, { id: "2", nome: "Freios" }, { id: "3", nome: "Pneus e suspensão" }, { id: "4", nome: "Revisão completa" }];
    expect(sugerirModelo("Freio fazendo barulho ao frear", modelos)?.id).toBe("2");
    expect(sugerirModelo("carro batendo na suspensão", modelos)?.id).toBe("3");
    expect(sugerirModelo("quero fazer a revisão dos 40 mil", modelos)?.id).toBe("4");
    expect(sugerirModelo("barulho ao frear", modelos)?.id).toBe("2");
    expect(sugerirModelo("barulho estranho", modelos)).toBeNull();
  });
});

describe("entrada × saída e histórico", () => {
  const item = (nome: string, situacao: "ok" | "atencao" | "avaria" | null, valor?: number) =>
    ({ categoria: "A", item: nome, situacao, ...(valor != null ? { valor, medida: { unidade: "mm" } } : {}) });
  const entrada = { km: 1000, combustivel: 25, itens: [item("Freio", "avaria"), item("Pneu", "atencao", 2.5), item("Luz", "ok")], avarias: [{ x: 1, y: 1, tipo: "risco" as const, descricao: "" }] };
  const saida = { km: 1012, combustivel: 50, itens: [item("Freio", "ok"), item("Pneu", "atencao", 7), item("Luz", "avaria")],
    avarias: [{ x: 1, y: 1, tipo: "risco" as const, descricao: "", preexistente: true }, { x: 5, y: 5, tipo: "amassado" as const, descricao: "" }],
    pertences: [{ id: "a", descricao: "Óculos", devolvido: true }, { id: "b", descricao: "Cadeirinha", devolvido: null }] };
  it("compara km, itens, avarias e pertences", () => {
    const c = compararChecklists(entrada, saida);
    expect(c.kmRodados).toBe(12);
    expect(c.melhoraram).toBe(1);
    expect(c.pioraram).toBe(1);
    expect(c.mudancas.find((m) => m.item === "Pneu")).toMatchObject({ valorDe: 2.5, valorPara: 7, sentido: "igual" });
    expect(c.avariasNovas).toBe(1);
    expect(c.pertencesNaoDevolvidos).toEqual(["Cadeirinha"]);
  });
  it("histórico: visitas mais recentes primeiro, medições em ordem e avarias da última entrada", () => {
    const base = { atendimento_id: "x", avarias: [] as typeof entrada.avarias };
    const h = historicoVeiculo([
      { ...base, ...entrada, id: "2", tipo: "entrada", numero: 2, finalizado_em: "2026-06-01T10:00:00Z", itens: [item("Pneu", "atencao", 2.5)], avarias: entrada.avarias },
      { ...base, ...entrada, id: "1", tipo: "entrada", numero: 1, finalizado_em: "2026-01-01T10:00:00Z", itens: [item("Pneu", "ok", 5)] },
      { ...base, ...entrada, id: "3", tipo: "entrada", numero: 3, finalizado_em: null },
    ]);
    expect(h.visitas.map((v) => v.id)).toEqual(["2", "1"]);
    expect(h.medicoes[0].pontos.map((p) => p.valor)).toEqual([5, 2.5]);
    expect(h.avariasAnteriores).toHaveLength(1);
  });
});

describe("região da avaria", () => {
  it("nomeia a região pelo ponto marcado na silhueta", () => {
    expect(regiaoAvaria(50, 2)).toBe("Para-choque dianteiro");
    expect(regiaoAvaria(50, 18)).toBe("Capô");
    expect(regiaoAvaria(50, 34)).toBe("Para-brisa");
    expect(regiaoAvaria(50, 55)).toBe("Teto");
    expect(regiaoAvaria(50, 74)).toBe("Vidro traseiro");
    expect(regiaoAvaria(50, 85)).toBe("Tampa do porta-malas");
    expect(regiaoAvaria(50, 97)).toBe("Para-choque traseiro");
    expect(regiaoAvaria(24, 42)).toBe("Porta dianteira esquerda");
    expect(regiaoAvaria(76, 60)).toBe("Porta traseira direita");
    expect(regiaoAvaria(25, 20)).toBe("Para-lama dianteiro esquerdo");
    expect(regiaoAvaria(75, 78)).toBe("Para-lama traseiro direito");
    expect(regiaoAvaria(17, 25)).toBe("Roda dianteira esquerda");
    expect(regiaoAvaria(83, 77)).toBe("Roda traseira direita");
    expect(regiaoAvaria(16, 33)).toBe("Retrovisor esquerdo");
  });
});

describe("pendências e km", () => {
  it("lista o que falta na ordem da tela", async () => {
    const { pendenciasChecklist } = await import("./checklist");
    expect(pendenciasChecklist({
      km: null, fotosFaltando: 2,
      itens: [
        { categoria: "Externo", situacao: "ok" }, { categoria: "Externo", situacao: null },
        { categoria: "Acessórios e documentos", situacao: null }, { categoria: "Pneus", situacao: "atencao" },
      ],
    })).toEqual([
      { secao: "entrada", texto: "km" },
      { secao: "fotos-veiculo", texto: "2 fotos" },
      { secao: "cat-externo", texto: "1 em Externo" },
      { secao: "cat-acessorios-e-documentos", texto: "1 em Acessórios e documentos" },
    ]);
  });
  it("avisa km menor ou com salto grande", async () => {
    const { avisoKm } = await import("./checklist");
    expect(avisoKm(48000, 48210)).toMatch(/Menor/);
    expect(avisoKm(78210, 48210)).toMatch(/30\.000 km a mais/);
    expect(avisoKm(49000, 48210)).toBeNull();
    expect(avisoKm(1000, null)).toBeNull();
  });
});

describe("medições e tempo de preenchimento", () => {
  it("inclui sulco, bateria e calibragem sem mexer no que já mede", async () => {
    const { incluirMedicoesRecomendadas } = await import("./checklist");
    const { itens, incluidas } = incluirMedicoesRecomendadas([
      { categoria: "Pneus", item: "Dianteiro esquerdo" },
      { categoria: "Pneus", item: "Estepe", medida: { unidade: "mm" } },
      { categoria: "Motor", item: "Bateria" },
      { categoria: "Motor", item: "Nível de óleo" },
    ]);
    expect(incluidas).toBe(3);
    expect(itens.map((i) => [i.item, i.medida?.unidade ?? null])).toEqual([
      ["Dianteiro esquerdo", "mm"], ["Estepe", "mm"], ["Calibragem", "psi"], ["Bateria", "V"], ["Nível de óleo", null],
    ]);
    expect(incluirMedicoesRecomendadas(itens).incluidas).toBe(0);
  });

  it("calcula e escreve a duração e a média", async () => {
    const { duracaoMinutos, textoDuracao, tempoMedioMinutos } = await import("./checklist");
    expect(duracaoMinutos("2026-12-12T10:00:00Z", "2026-12-12T10:12:20Z")).toBe(12);
    expect(duracaoMinutos(null, "2026-12-12T10:00:00Z")).toBeNull();
    expect(textoDuracao(8)).toBe("8 min");
    expect(textoDuracao(65)).toBe("1 h 05 min");
    expect(tempoMedioMinutos([
      { iniciado_em: "2026-12-12T10:00:00Z", finalizado_em: "2026-12-12T10:10:00Z" },
      { iniciado_em: "2026-12-12T10:00:00Z", finalizado_em: "2026-12-12T10:20:00Z" },
      { iniciado_em: "2026-12-10T10:00:00Z", finalizado_em: "2026-12-12T10:00:00Z" },
      { iniciado_em: null, finalizado_em: "2026-12-12T10:00:00Z" },
    ])).toBe(15);
  });
});

describe("respostas por item, tudo OK e vistas", () => {
  it("deduz as respostas e respeita o que o modelo define", async () => {
    const { opcoesItem, situacoesDoItem, rotuloSituacao, textoParaItensModelo, itensModeloParaTexto } = await import("./checklist");
    expect(opcoesItem({ categoria: "Acessórios e documentos", item: "Macaco" })).toBe("presenca");
    expect(opcoesItem({ categoria: "Motor", item: "Nível de óleo" })).toBe("sem_ausente");
    expect(opcoesItem({ categoria: "Interno", item: "Painel e luzes de alerta" })).toBe("sem_ausente");
    expect(opcoesItem({ categoria: "Pneus", item: "Estepe", medida: { unidade: "mm" } })).toBe("sem_ausente");
    expect(opcoesItem({ categoria: "Externo", item: "Capô" })).toBe("todas");
    expect(situacoesDoItem({ categoria: "Acessórios", item: "Macaco" }).map((s) => s.rotulo)).toEqual(["Presente", "Ausente"]);
    expect(rotuloSituacao("ok", { categoria: "Acessórios", item: "Macaco" })).toBe("Presente");
    expect(rotuloSituacao("ok")).toBe("OK");
    const itens = textoParaItensModelo("Extras: Tapete {presença}\nPneus: Estepe [mm min 1,6] {sem ausente}\nExterno: Antena {todas}");
    expect(itens).toEqual([
      { categoria: "Extras", item: "Tapete", opcoes: "presenca" },
      { categoria: "Pneus", item: "Estepe", medida: { unidade: "mm", min: 1.6 }, opcoes: "sem_ausente" },
      { categoria: "Externo", item: "Antena", opcoes: "todas" },
    ]);
    expect(textoParaItensModelo(itensModeloParaTexto(itens))).toEqual(itens);
  });

  it("tudo OK pula itens respondidos e medições com limite sem valor", async () => {
    const { pendentesParaTudoOk } = await import("./checklist");
    expect(pendentesParaTudoOk([
      { situacao: null },
      { situacao: "atencao" },
      { situacao: null, medida: { unidade: "mm", min: 1.6 }, valor: null },
      { situacao: null, medida: { unidade: "psi" }, valor: null },
    ])).toEqual([0, 3]);
  });

  it("nomeia a região em cada vista", async () => {
    const { regiaoAvaria } = await import("./checklist");
    expect(regiaoAvaria(50, 25, "frente")).toBe("Para-brisa");
    expect(regiaoAvaria(20, 58, "frente")).toBe("Farol direito");
    expect(regiaoAvaria(80, 58, "traseira")).toBe("Lanterna direito");
    expect(regiaoAvaria(50, 72, "traseira")).toBe("Para-choque traseiro");
    expect(regiaoAvaria(21, 75, "esquerda")).toBe("Roda dianteira esquerda");
    expect(regiaoAvaria(40, 55, "esquerda")).toBe("Porta dianteira esquerda");
    expect(regiaoAvaria(60, 55, "direita")).toBe("Porta dianteira direita");
    expect(regiaoAvaria(50, 18)).toBe("Capô");
  });
});

describe("escolherModelo", () => {
  const modelos = [
    { id: "p", nome: "Revisão completa", padrao: true, tipo_veiculo: null },
    { id: "f", nome: "Freios", padrao: false, tipo_veiculo: null },
    { id: "m", nome: "Moto", padrao: false, tipo_veiculo: "moto" as const },
    { id: "u", nome: "Utilitário de carga", padrao: false, tipo_veiculo: "utilitario" as const },
  ];
  it("carro sem pista no relato usa o padrão e nunca o modelo de moto", () => {
    expect(escolherModelo("", "carro", modelos)).toEqual({ modelo: modelos[0], motivo: "padrao" });
    expect(escolherModelo("", null, modelos).modelo?.id).toBe("p");
  });
  it("moto usa o modelo próprio no lugar do padrão genérico", () => {
    expect(escolherModelo("", "moto", modelos)).toEqual({ modelo: modelos[2], motivo: "tipo" });
  });
  it("o relato escolhe entre os modelos que servem para o tipo", () => {
    expect(escolherModelo("barulho ao frear", "carro", modelos)).toEqual({ modelo: modelos[1], motivo: "relato" });
    expect(escolherModelo("barulho ao frear", "utilitario", modelos).modelo?.id).toBe("f");
  });
  it("modelo pronto de moto lê medições e presença", () => {
    const moto = MODELOS_PRONTOS.find((m) => m.id === "moto")!;
    expect(moto.tipo_veiculo).toBe("moto");
    const itens = textoParaItensModelo(moto.texto);
    expect(itens.find((i) => i.item === "Dianteiro")?.medida?.unidade).toBe("mm");
    expect(itens.find((i) => i.item === "Capacete")?.opcoes).toBe("presenca");
  });
});
