import { describe, expect, it } from "vitest";
import { esquemaCliente, esquemaVeiculo } from "./esquemas";

const uuid = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

describe("esquemaVeiculo", () => {
  it("normaliza placa e converte números", () => {
    const r = esquemaVeiculo.parse({ cliente_id: uuid, placa: "abc-1234", ano: "2015", km_atual: "45.000", chassi: "", marca: " Fiat " });
    expect(r).toMatchObject({ placa: "ABC1234", ano: 2015, km_atual: 45000, chassi: null, marca: "Fiat" });
  });
  it("campos opcionais vazios viram null", () => {
    const r = esquemaVeiculo.parse({ cliente_id: uuid, placa: "BRA2E19", ano: "", km_atual: "" });
    expect(r.ano).toBeNull();
    expect(r.km_atual).toBeNull();
  });
  it("rejeita placa, ano e chassi inválidos", () => {
    const r = esquemaVeiculo.safeParse({ cliente_id: uuid, placa: "AB-12", ano: "1800", chassi: "123" });
    expect(r.success).toBe(false);
    const campos = r.error!.issues.map((i) => i.path[0]);
    expect(campos).toEqual(expect.arrayContaining(["placa", "ano", "chassi"]));
  });
});

describe("esquemaCliente", () => {
  it("limpa máscara de documento e telefone", () => {
    const r = esquemaCliente.parse({ tipo_pessoa: "PF", nome: "João", documento: "529.982.247-25", telefone: "(11) 99999-8888", email: "" });
    expect(r).toMatchObject({ documento: "52998224725", telefone: "11999998888", email: null });
  });
  it("valida CPF/CNPJ conforme o tipo", () => {
    expect(esquemaCliente.safeParse({ tipo_pessoa: "PJ", nome: "Empresa", documento: "52998224725" }).success).toBe(false);
    expect(esquemaCliente.safeParse({ tipo_pessoa: "PJ", nome: "Empresa", documento: "11.222.333/0001-81" }).success).toBe(true);
  });
  it("dados fiscais do PJ", () => {
    const base = { tipo_pessoa: "PJ", nome: "Empresa", documento: "11.222.333/0001-81" };
    const ok = esquemaCliente.parse({ ...base, indicador_ie: "contribuinte", inscricao_estadual: "110.042.490.114", uf: "SP", codigo_ibge: "3550308", inscricao_municipal: "123 45" });
    expect(ok).toMatchObject({ inscricao_estadual: "110042490114", inscricao_municipal: "12345", codigo_ibge: "3550308" });
    expect(esquemaCliente.parse({ ...base, indicador_ie: "isento", inscricao_estadual: "isento" }).inscricao_estadual).toBe("ISENTO");
    expect(esquemaCliente.safeParse({ ...base, indicador_ie: "contribuinte" }).success).toBe(false);
    expect(esquemaCliente.safeParse({ ...base, uf: "RJ", codigo_ibge: "3550308" }).success).toBe(false);
    expect(esquemaCliente.safeParse({ ...base, indicador_ie: "outro" }).success).toBe(false);
    expect(esquemaCliente.safeParse({ ...base, email_nota: "x@" }).success).toBe(false);
  });
});
