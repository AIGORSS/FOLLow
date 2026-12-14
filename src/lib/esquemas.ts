import { z } from "zod";
import {
  normalizarPlaca, somenteDigitos, validarCNPJ, validarCPF, validarPlaca,
} from "@/lib/validacao";
import type { EstadoForm } from "@/lib/tipos";

/** Texto opcional: ausente ou em branco vira null. */
const opcional = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? v.trim() : null));

export const esquemaCliente = z
  .object({
    tipo_pessoa: z.enum(["PF", "PJ"]),
    nome: z.string().trim().min(2, "Informe o nome"),
    documento: opcional.transform((v) => (v ? somenteDigitos(v) : null)),
    telefone: opcional.transform((v) => (v ? somenteDigitos(v) : null)),
    email: opcional.refine((v) => !v || z.email().safeParse(v).success, "E-mail inválido"),
    cep: opcional.transform((v) => (v ? somenteDigitos(v) : null)),
    endereco: opcional,
    observacoes: opcional,
  })
  .superRefine((d, ctx) => {
    if (d.documento) {
      const ok = d.tipo_pessoa === "PF" ? validarCPF(d.documento) : validarCNPJ(d.documento);
      if (!ok) ctx.addIssue({ code: "custom", path: ["documento"], message: d.tipo_pessoa === "PF" ? "CPF inválido" : "CNPJ inválido" });
    }
    if (d.telefone && (d.telefone.length < 10 || d.telefone.length > 13)) {
      ctx.addIssue({ code: "custom", path: ["telefone"], message: "Telefone inválido (inclua o DDD)" });
    }
    if (d.cep && d.cep.length !== 8) {
      ctx.addIssue({ code: "custom", path: ["cep"], message: "CEP deve ter 8 dígitos" });
    }
  });

function inteiroOpcional(
  v: string | null, ctx: z.RefinementCtx, min: number, max: number, mensagem: string,
): number | null {
  if (v === null || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) {
    ctx.addIssue({ code: "custom", message: mensagem });
    return z.NEVER;
  }
  return n;
}

export const esquemaVeiculo = z.object({
  cliente_id: z.uuid("Selecione o cliente"),
  placa: z
    .string()
    .trim()
    .refine(validarPlaca, "Placa inválida (ex.: ABC-1234 ou ABC1D23)")
    .transform(normalizarPlaca),
  marca: opcional,
  modelo: opcional,
  ano: opcional.transform((v, ctx) => inteiroOpcional(v, ctx, 1900, 2100, "Ano inválido")),
  cor: opcional,
  versao: opcional.refine((v) => !v || v.length <= 80, "Versão muito longa"),
  motorizacao: opcional.refine((v) => !v || v.length <= 40, "Motorização muito longa"),
  combustivel: opcional.refine((v) => !v || v.length <= 20, "Combustível inválido"),
  tipo: opcional.refine((v) => !v || ["carro", "moto", "utilitario"].includes(v), "Tipo inválido"),
  chassi: opcional
    .transform((v) => (v ? v.toUpperCase().replace(/\s/g, "") : null))
    .refine((v) => !v || /^[A-HJ-NPR-Z0-9]{17}$/.test(v), "Chassi deve ter 17 caracteres (sem I, O, Q)"),
  km_atual: opcional.transform((v, ctx) =>
    inteiroOpcional(v ? somenteDigitos(v) : null, ctx, 0, 9_999_999, "Km inválido"),
  ),
  observacoes: opcional,
});

export const esquemaConvite = z.object({
  email: z.email("E-mail inválido").trim().toLowerCase(),
  nome: opcional,
  papel: z.enum(["admin", "atendente", "mecanico"]),
});

/** Converte FormData em objeto de strings (para validação e para repopular o form). */
export function lerForm(formData: FormData): Record<string, string> {
  const valores: Record<string, string> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$ACTION")) valores[k] = v;
  });
  return valores;
}

export function errosDoZod(erro: z.ZodError, valores: Record<string, string>): EstadoForm {
  const campos: Record<string, string> = {};
  for (const issue of erro.issues) {
    const chave = String(issue.path[0] ?? "");
    if (chave && !campos[chave]) campos[chave] = issue.message;
  }
  return { erro: "Corrija os campos destacados.", campos, valores };
}
