import { describe, expect, it } from "vitest";
import { crc16, gerarPixCopiaECola, normalizarChavePix, textoPix } from "./pix";

describe("pix", () => {
  it("CRC16 igual ao exemplo do manual do Banco Central", () => {
    expect(crc16("123456789")).toBe("29B1");
    const exemplo = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
    expect(crc16(exemplo)).toBe("1D3D");
  });

  it("monta o copia e cola com valor e identificador", () => {
    const codigo = gerarPixCopiaECola({
      chave: "123e4567-e12b-12d1-a456-426655440000", nome: "Auto Center São José", cidade: "São Paulo", valor: 1234.5, identificador: "OS-42",
    });
    expect(codigo).toContain("0014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000");
    expect(codigo).toContain("54071234.50");
    expect(codigo).toContain("5920AUTO CENTER SAO JOSE");
    expect(codigo).toContain("6009SAO PAULO");
    expect(codigo).toContain("62080504OS42");
    expect(codigo.slice(-4)).toBe(crc16(codigo.slice(0, -4)));
  });

  it("sem valor e sem identificador", () => {
    const codigo = gerarPixCopiaECola({ chave: "+5511999998888", nome: "Oficina", cidade: "" });
    expect(codigo).not.toContain("54");
    expect(codigo).toContain("6006BRASIL");
    expect(codigo).toContain("62070503***6304");
  });

  it("normaliza as chaves", () => {
    expect(normalizarChavePix("cpf", "123.456.789-09")).toBe("12345678909");
    expect(normalizarChavePix("cnpj", "12.345.678/0001-95")).toBe("12345678000195");
    expect(normalizarChavePix("telefone", "(11) 99999-8888")).toBe("+5511999998888");
    expect(normalizarChavePix("telefone", "+55 11 99999-8888")).toBe("+5511999998888");
    expect(normalizarChavePix("email", " Pix@Oficina.com.br ")).toBe("pix@oficina.com.br");
    expect(normalizarChavePix("aleatoria", "123E4567-E12B-12D1-A456-426655440000")).toBe("123e4567-e12b-12d1-a456-426655440000");
    expect(normalizarChavePix("cpf", "123")).toBeNull();
    expect(normalizarChavePix("email", "sem-arroba")).toBeNull();
  });

  it("limpa textos", () => {
    expect(textoPix("Mecânica Ação & Cia.", 25)).toBe("MECANICA ACAO CIA");
    expect(textoPix("Uma cidade com nome bem comprido", 15)).toBe("UMA CIDADE COM");
  });
});
