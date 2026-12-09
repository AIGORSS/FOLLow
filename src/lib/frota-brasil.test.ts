import { describe, expect, it } from "vitest";
import { detalhesVeiculo, FROTA_BRASIL, marcaFrota, versaoDoModelo, versaoSemModelo } from "./frota-brasil";
import { logoMarca } from "./veiculo-modelo";

describe("frota brasileira", () => {
  it("acha a marca pelo nome ou pelo nome da FIPE", () => {
    expect(marcaFrota("volkswagen")?.marca).toBe("Volkswagen");
    expect(marcaFrota("VW - VolksWagen")?.marca).toBe("Volkswagen");
    expect(marcaFrota("GM - Chevrolet")?.modelos[0]).toBe("Onix");
    expect(marcaFrota("Citroen")?.marca).toBe("Citroën");
    expect(marcaFrota("Kia Motors")?.marca).toBe("Kia");
    expect(marcaFrota("Marca Inventada")).toBeUndefined();
  });
  it("não repete marca nem modelo e quase todas têm logo", () => {
    const marcas = FROTA_BRASIL.map((m) => m.marca.toLowerCase());
    expect(new Set(marcas).size).toBe(marcas.length);
    for (const m of FROTA_BRASIL) expect(new Set(m.modelos.map((x) => x.toLowerCase())).size).toBe(m.modelos.length);
    const semLogo = FROTA_BRASIL.filter((m) => !logoMarca(m.marca)).map((m) => m.marca);
    expect(semLogo).toEqual(["Effa"]);
  });
  it("liga a versão da FIPE ao modelo", () => {
    expect(versaoDoModelo("ONIX HATCH LT 1.0 12V Flex 5p Mec.", "Onix")).toBe(true);
    expect(versaoDoModelo("Onix Plus LTZ 1.0 Turbo", "Onix")).toBe(true);
    expect(versaoDoModelo("Corolla Cross XRE 2.0", "Corolla")).toBe(true);
    expect(versaoDoModelo("Polo Sedan 1.6", "Polo Sedan")).toBe(true);
    expect(versaoDoModelo("Golf GTI 2.0", "Gol")).toBe(false);
    expect(versaoSemModelo("ONIX HATCH LT 1.0 12V Flex 5p Mec.", "Onix")).toBe("HATCH LT 1.0 12V Flex 5p Mec.");
    expect(versaoSemModelo("Civic EXL 2.0", "Fit")).toBe("Civic EXL 2.0");
  });
  it("monta os detalhes sem repetir a motorização", () => {
    expect(detalhesVeiculo({ modelo: "Onix", versao: "Onix LT 1.0 Turbo", motorizacao: "1.0 Turbo", combustivel: "Flex", cor: "Prata" }))
      .toEqual(["LT 1.0 Turbo", "Flex", "Prata"]);
    expect(detalhesVeiculo({ modelo: "Gol", motorizacao: "1.0", cor: "Branco" })).toEqual(["1.0", "Branco"]);
  });
});
