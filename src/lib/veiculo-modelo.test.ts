import { describe, expect, it } from "vitest";
import {
  buscaPorDescricao, chaveModelo, combustivelDe, corDoCarro, escolherArtigo, lerImagemCommons, logoMarca, marcaCurta, modeloBase, motorizacaoDe,
} from "./veiculo-modelo";

describe("modelo base", () => {
  it("tira versão, carroceria e motor do nome FIPE", () => {
    expect(modeloBase("Civic Sedan EXL 2.0 Flex 16V Aut.")).toBe("Civic");
    expect(modeloBase("Grand Siena ATTRACTIVE 1.4 Evo F.Flex 8V")).toBe("Grand Siena");
    expect(modeloBase("T-Cross Comfortline 1.0 TSI Flex Aut.")).toBe("T-Cross");
    expect(modeloBase("Onix HATCH LT 1.0 8V FlexPower 5p Mec.")).toBe("Onix");
    expect(modeloBase("Corolla Cross XRE 2.0 16V Flex Aut.")).toBe("Corolla Cross");
    expect(modeloBase("HR-V EXL 1.5 Flex TB 16V 5p Aut.")).toBe("HR-V");
    expect(modeloBase("Gol 1.0")).toBe("Gol");
    expect(modeloBase("Comfortline")).toBe("Comfortline");
    expect(modeloBase("")).toBe("");
  });
  it("chave junta marca curta e modelo base", () => {
    expect(chaveModelo("Honda", "Civic Sedan EXL 2.0")).toBe("honda civic");
    expect(chaveModelo("GM - Chevrolet", "Onix HATCH LT 1.0")).toBe("chevrolet onix");
    expect(chaveModelo("VW - VolksWagen", "T-Cross Comfortline")).toBe("volkswagen t cross");
    expect(chaveModelo(null, "Civic")).toBeNull();
  });
  it("marca curta", () => {
    expect(marcaCurta("Caoa Chery/Chery")).toBe("Chery");
    expect(marcaCurta("Kia Motors")).toBe("Kia");
  });
});

describe("motorização e combustível", () => {
  it("lê a cilindrada e o turbo", () => {
    expect(motorizacaoDe("Civic Sedan EXL 2.0 Flex 16V Aut.")).toBe("2.0");
    expect(motorizacaoDe("Polo Highline 1.0 TSI Flex Aut.")).toBe("1.0 Turbo");
    expect(motorizacaoDe("HR-V EXL 1.5 Flex TB 16V")).toBe("1.5 Turbo");
    expect(motorizacaoDe("Dolphin EV")).toBe("Elétrico");
    expect(motorizacaoDe("Gol")).toBeNull();
  });
  it("combustível pelo nome ou pelo ano", () => {
    expect(combustivelDe("Civic EXL 2.0 Flex")).toBe("Flex");
    expect(combustivelDe("Hilux SRV 2.8", "2020 Diesel")).toBe("Diesel");
    expect(combustivelDe("Corolla 1.8 Hybrid")).toBe("Híbrido");
    expect(combustivelDe("Fusca 1.3", "1975 Gasolina")).toBe("Gasolina");
    expect(combustivelDe("X")).toBeNull();
  });
});

describe("logo e cor", () => {
  it("acha o logo pela marca, inclusive com nomes da FIPE", () => {
    expect(logoMarca("Honda")).toBe("/marcas/honda.png");
    expect(logoMarca("GM - Chevrolet")).toBe("/marcas/chevrolet.png");
    expect(logoMarca("VW - VolksWagen")).toBe("/marcas/volkswagen.png");
    expect(logoMarca("vw")).toBe("/marcas/volkswagen.png");
    expect(logoMarca("Land Rover")).toBe("/marcas/land-rover.png");
    expect(logoMarca("Citroën")).toBe("/marcas/citroen.png");
    expect(logoMarca("Gurgel")).toBeNull();
  });
  it("cor do desenho", () => {
    expect(corDoCarro("Prata")).toBe("#cbd5e1");
    expect(corDoCarro("Branco Perolizado")).toBe("#f8fafc");
    expect(corDoCarro(null)).toBe("#94a3b8");
  });
});

describe("Wikipédia", () => {
  const busca = { query: { pages: {
    "1": { index: 2, title: "Honda Civic", pageimage: "2017_Honda_Civic.jpg" },
    "2": { index: 1, title: "Honda", pageimage: "Honda_logo.svg" },
    "3": { index: 3, title: "Civic (bairro)", pageimage: "Praca.jpg" },
  } } };
  it("escolhe o artigo do modelo com foto", () => {
    expect(escolherArtigo(busca, "Honda", "Civic")).toEqual({ artigo: "Honda Civic", arquivo: "2017_Honda_Civic.jpg" });
    expect(escolherArtigo({ query: { pages: {} } }, "Honda", "Civic")).toBeNull();
    expect(escolherArtigo(null, "Honda", "Civic")).toBeNull();
  });
  it("lê a imagem do Commons com autor e licença", () => {
    const r = lerImagemCommons({ query: { pages: { "-1": { imageinfo: [{
      thumburl: "https://upload.wikimedia.org/a/640px-x.jpg",
      descriptionurl: "https://commons.wikimedia.org/wiki/File:x.jpg",
      extmetadata: { Artist: { value: '<a href="//x">Fulano</a>' }, LicenseShortName: { value: "CC BY-SA 4.0" } },
    }] } } } }, "Honda Civic");
    expect(r).toEqual({ url: "https://upload.wikimedia.org/a/640px-x.jpg", pagina: "https://commons.wikimedia.org/wiki/File:x.jpg", credito: "Fulano", licenca: "CC BY-SA 4.0", artigo: "Honda Civic" });
  });
  it("recusa arquivo fora do Commons ou não livre", () => {
    expect(lerImagemCommons({ query: { pages: { "-1": { missing: "", imageinfo: [] } } } }, "x")).toBeNull();
    expect(lerImagemCommons({ query: { pages: { "1": { imageinfo: [{ thumburl: "https://evil.com/x.jpg", descriptionurl: "https://commons.wikimedia.org/x" }] } } } }, "x")).toBeNull();
    expect(lerImagemCommons({ query: { pages: { "1": { imageinfo: [{
      thumburl: "https://upload.wikimedia.org/x.jpg", descriptionurl: "https://commons.wikimedia.org/x",
      extmetadata: { LicenseShortName: { value: "Fair use" } } }] } } } }, "x")).toBeNull();
  });
});

describe("buscaPorDescricao", () => {
  const civic = { marca: "Honda", modelo: "Civic Sedan EXL 2.0 Flex 16V Aut.", ano: 2018, motorizacao: "2.0", combustivel: "Flex", cor: "Prata" };
  const onix = { marca: "GM - Chevrolet", modelo: "Onix 1.0 Turbo", ano: 2021, motorizacao: "1.0 Turbo", combustivel: "Flex", cor: "Branco" };
  it("uma palavra fica com a busca simples", () => expect(buscaPorDescricao("civic")).toBeNull());
  it("filtra pela palavra mais longa e confere o resto", () => {
    const b = buscaPorDescricao("civic 2018")!;
    expect(b.filtros[0]).toBe("modelo.ilike.%civic%");
    expect(b.confere(civic)).toBe(true);
    expect(b.confere(onix)).toBe(false);
    expect(buscaPorDescricao("honda 2.0")!.confere(civic)).toBe(true);
    expect(buscaPorDescricao("onix branco")!.confere(onix)).toBe(true);
    expect(buscaPorDescricao("onix prata")!.confere(onix)).toBe(false);
  });
});

describe("combustível pelo ano da FIPE", () => {
  it("lê Flex no texto do ano", () => {
    expect(combustivelDe("ONIX HATCH 1.0 12V TB 5p Mec.", "Flex")).toBe("Flex");
    expect(combustivelDe("Hilux 2.8", "Diesel")).toBe("Diesel");
  });
});
