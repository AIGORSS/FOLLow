import { describe, expect, it } from "vitest";
import { VIDEOS, capituloEm, seg, tempo, trechoDaTela } from "./ajuda";

const titulo = (r: ReturnType<typeof trechoDaTela>) => `${r.video}:${VIDEOS[r.video].capitulos[r.capitulo].titulo}`;

describe("ajuda", () => {
  it("converte tempos", () => {
    expect(seg("1:07")).toBe(67);
    expect(tempo(67)).toBe("1:07");
    expect(tempo(5.9)).toBe("0:05");
  });

  it("capítulos em ordem, sem buracos negativos", () => {
    for (const v of Object.values(VIDEOS)) {
      v.capitulos.forEach((c, i) => {
        expect(c.fim).toBeGreaterThan(c.inicio);
        if (i) expect(c.inicio).toBeGreaterThanOrEqual(v.capitulos[i - 1].fim);
      });
    }
  });

  it("escolhe o trecho certo para cada tela e perfil", () => {
    expect(titulo(trechoDaTela("/", "admin"))).toBe("dono:Painel: o resumo do dia");
    expect(titulo(trechoDaTela("/", "atendente"))).toBe("balcao:Agenda do dia");
    expect(titulo(trechoDaTela("/", "mecanico"))).toBe("mecanico:Minhas OS");
    expect(titulo(trechoDaTela("/patio", "admin"))).toBe("dono:Pátio: cada carro em uma coluna");
    expect(titulo(trechoDaTela("/patio", "atendente"))).toBe("balcao:Acompanhar no Pátio");
    expect(titulo(trechoDaTela("/atendimentos/abc/checklist", "atendente"))).toBe("balcao:Check-list: km e combustível");
    expect(titulo(trechoDaTela("/atendimentos/abc", "admin"))).toBe("balcao:Montar o orçamento");
    expect(titulo(trechoDaTela("/atendimentos/abc", "mecanico"))).toBe("mecanico:Concluir e iniciar tarefas");
    expect(titulo(trechoDaTela("/ajustes/oficina", "admin"))).toBe("dono:Logo e cor da oficina");
    expect(titulo(trechoDaTela("/ajustes/agenda", "atendente"))).toBe("cliente:Agendar pelo link da oficina");
    // Atendente não tem o vídeo do dono: cai no vídeo do próprio perfil.
    expect(titulo(trechoDaTela("/financeiro", "atendente"))).toBe("balcao:Agenda do dia");
    expect(titulo(trechoDaTela("/clientes", "admin"))).toBe("dono:Painel: o resumo do dia");
  });

  it("acha o capítulo pelo tempo do vídeo", () => {
    expect(capituloEm(VIDEOS.dono, 0)).toBe(0);
    expect(capituloEm(VIDEOS.dono, 20)).toBe(1);
    expect(capituloEm(VIDEOS.dono, 200)).toBe(VIDEOS.dono.capitulos.length - 1);
  });
});
