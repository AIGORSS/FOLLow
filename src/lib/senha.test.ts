import { describe, expect, it } from "vitest";
import { problemaNaSenha } from "./senha";

describe("problemaNaSenha", () => {
  it("aceita senha boa", () => {
    expect(problemaNaSenha("Pneu-Azul-2048")).toBeNull();
    expect(problemaNaSenha("motor9verde4")).toBeNull();
  });
  it("exige tamanho, letras e números", () => {
    expect(problemaNaSenha("abc123")).toMatch(/10 caracteres/);
    expect(problemaNaSenha("somenteletras")).toMatch(/letras e números/);
    expect(problemaNaSenha("12345678901")).toMatch(/letras e números/);
    expect(problemaNaSenha("a".repeat(73))).toMatch(/72/);
  });
  it("recusa senhas comuns e repetitivas", () => {
    expect(problemaNaSenha("Senha12345")).toMatch(/comum/);
    expect(problemaNaSenha("autosyn2026")).toMatch(/comum/);
    expect(problemaNaSenha("1q2w3e4r5t")).toMatch(/comum/);
    expect(problemaNaSenha("aaaa111111")).toMatch(/repetitiva/);
  });
  it("recusa e-mail ou nome dentro da senha", () => {
    expect(problemaNaSenha("joaosilva2026", { email: "joaosilva@x.com" })).toMatch(/e-mail/);
    expect(problemaNaSenha("Mariana2026x", { nome: "Mariana Souza" })).toMatch(/nome/);
  });
});
