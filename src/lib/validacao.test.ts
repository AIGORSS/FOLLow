import { describe, expect, it } from "vitest";
import {
  formatarDocumento, formatarPlaca, formatarTelefone, linkWhatsApp,
  normalizarPlaca, validarCNPJ, validarCPF, validarPlaca,
} from "./validacao";

describe("CPF", () => {
  it("aceita CPF válido com ou sem máscara", () => {
    expect(validarCPF("529.982.247-25")).toBe(true);
    expect(validarCPF("52998224725")).toBe(true);
  });
  it("rejeita dígito errado, repetidos e tamanho errado", () => {
    expect(validarCPF("52998224724")).toBe(false);
    expect(validarCPF("11111111111")).toBe(false);
    expect(validarCPF("123")).toBe(false);
  });
});

describe("CNPJ", () => {
  it("aceita CNPJ válido", () => {
    expect(validarCNPJ("11.222.333/0001-81")).toBe(true);
  });
  it("rejeita inválido", () => {
    expect(validarCNPJ("11222333000180")).toBe(false);
    expect(validarCNPJ("00000000000000")).toBe(false);
  });
});

describe("Placa", () => {
  it("normaliza e valida padrão antigo e Mercosul", () => {
    expect(normalizarPlaca("abc-1234")).toBe("ABC1234");
    expect(validarPlaca("abc-1234")).toBe(true);
    expect(validarPlaca("BRA2E19")).toBe(true);
    expect(validarPlaca("AB12345")).toBe(false);
    expect(validarPlaca("ABCD123")).toBe(false);
  });
  it("formata", () => {
    expect(formatarPlaca("abc1234")).toBe("ABC-1234");
    expect(formatarPlaca("bra2e19")).toBe("BRA2E19");
  });
});

describe("Formatação", () => {
  it("documento e telefone", () => {
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarTelefone("11999998888")).toBe("(11) 99999-8888");
    expect(formatarTelefone("1133334444")).toBe("(11) 3333-4444");
  });
  it("link do WhatsApp", () => {
    expect(linkWhatsApp("(11) 99999-8888")).toBe("https://wa.me/5511999998888");
    expect(linkWhatsApp("123")).toBeNull();
  });
});
