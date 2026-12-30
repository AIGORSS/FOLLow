import { describe, expect, it } from "vitest";
import { abrirBackup, cifrarBackup } from "./backup-cripto";
import { abrir, gerarSql } from "../../scripts/backup/abrir.mjs";

const senha = "uma-senha-bem-comprida-de-teste-123";
const copia = {
  versao: 1, criado_em: "2027-01-15T05:37:00.000Z",
  tabelas: [
    { schema: "public", tabela: "clientes", colunas: ["id", "nome"], linhas: [{ id: 1, nome: "Ana $j$ 'aspas'" }] },
    { schema: "auth", tabela: "users", colunas: ["id"], linhas: [] },
  ],
};

describe("backup", () => {
  it("cifra e abre de volta igual", () => {
    const json = JSON.stringify(copia);
    const arq = cifrarBackup(json, senha);
    expect(arq.subarray(0, 6).toString()).toBe("ASBKP1");
    expect(arq.includes(Buffer.from("Ana"))).toBe(false);
    expect(abrirBackup(arq, senha)).toBe(json);
  });
  it("recusa senha errada e arquivo mexido", () => {
    const arq = cifrarBackup("{}", senha);
    expect(() => abrirBackup(arq, "outra-senha-bem-comprida-000")).toThrow("Senha errada");
    arq[arq.length - 1] ^= 1;
    expect(() => abrirBackup(arq, senha)).toThrow("Senha errada");
    expect(() => abrirBackup(Buffer.from("qualquer coisa"), senha)).toThrow("Não é um backup");
  });
  it("o script de restauração abre o que o site gravou", () => {
    expect(abrir(cifrarBackup(JSON.stringify(copia), senha), senha)).toBe(JSON.stringify(copia));
  });
  it("gera SQL com contas antes do app e sem quebrar com aspas", () => {
    const sql: string = gerarSql(copia);
    expect(sql.indexOf('delete from "auth"."users"')).toBeLessThan(sql.indexOf('delete from "public"."clientes"'));
    expect(sql).toContain("Ana $j$ 'aspas'");
    expect(sql).toContain("session_replication_role = replica");
    expect(gerarSql(copia, { somar: true })).not.toContain("delete from");
    expect(gerarSql(copia, { tabelas: ["auth"] })).not.toContain("clientes");
  });
});
