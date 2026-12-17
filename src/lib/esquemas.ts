import { z } from "zod";
import {
  normalizarPlaca, somenteDigitos, validarCNPJ, validarCPF, validarPlaca,
} from "@/lib/validacao";
import type { EstadoForm } from "@/lib/tipos";
import { INDICADORES_IE, UFS, validarIbge } from "@/lib/fiscal";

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
    logradouro: opcional.refine((v) => !v || v.length <= 150, "Até 150 caracteres"),
    numero: opcional.refine((v) => !v || v.length <= 20, "Até 20 caracteres"),
    complemento: opcional.refine((v) => !v || v.length <= 60, "Até 60 caracteres"),
    bairro: opcional.refine((v) => !v || v.length <= 60, "Até 60 caracteres"),
    municipio: opcional.refine((v) => !v || v.length <= 60, "Até 60 caracteres"),
    uf: opcional.refine((v) => !v || v in UFS, "UF inválida"),
    codigo_ibge: opcional.transform((v) => (v ? somenteDigitos(v) : null)),
    nome_fantasia: opcional.refine((v) => !v || v.length <= 120, "Até 120 caracteres"),
    indicador_ie: opcional.refine((v) => !v || INDICADORES_IE.some((i) => i.valor === v), "Escolha uma opção"),
    inscricao_estadual: opcional.transform((v) => (v ? (/^isento$/i.test(v) ? "ISENTO" : somenteDigitos(v)) : null)),
    inscricao_municipal: opcional.transform((v) => (v ? v.replace(/\s/g, "") : null)),
    email_nota: opcional.refine((v) => !v || z.email().safeParse(v).success, "E-mail inválido"),
  })
  .superRefine((d, ctx) => {
    if (d.codigo_ibge && !validarIbge(d.codigo_ibge, d.uf)) {
      ctx.addIssue({ code: "custom", path: ["codigo_ibge"], message: d.uf ? `Código IBGE não é de ${d.uf}` : "Código IBGE deve ter 7 dígitos" });
    }
    if (d.inscricao_estadual && d.inscricao_estadual !== "ISENTO" && !/^\d{2,14}$/.test(d.inscricao_estadual)) {
      ctx.addIssue({ code: "custom", path: ["inscricao_estadual"], message: "Só números (até 14) ou ISENTO" });
    }
    if (d.indicador_ie === "contribuinte" && (!d.inscricao_estadual || d.inscricao_estadual === "ISENTO")) {
      ctx.addIssue({ code: "custom", path: ["inscricao_estadual"], message: "Contribuinte do ICMS precisa da inscrição estadual" });
    }
    if (d.inscricao_municipal && !/^[0-9A-Za-z./-]{1,20}$/.test(d.inscricao_municipal)) {
      ctx.addIssue({ code: "custom", path: ["inscricao_municipal"], message: "Inscrição municipal inválida" });
    }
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
