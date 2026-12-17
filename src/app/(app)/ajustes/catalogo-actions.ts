"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { lerForm, errosDoZod } from "@/lib/esquemas";
import { lerDecimal } from "@/lib/orcamento";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";
import { somenteDigitos } from "@/lib/validacao";
import { validarCest, validarCfop, validarGtin, validarNcm } from "@/lib/fiscal";

const texto = z.string().optional().transform((v) => (v?.trim() ? v.trim() : null));
const decimal = (rotulo: string, obrigatorio = false) =>
  z.string().optional().transform((v, ctx) => {
    const n = lerDecimal(v ?? "");
    if (n == null) {
      if (obrigatorio || v?.trim()) ctx.addIssue({ code: "custom", message: `Informe ${rotulo} (ex.: 150,00)` });
      return obrigatorio ? z.NEVER : null;
    }
    if (n < 0 || n > 9_999_999) {
      ctx.addIssue({ code: "custom", message: `${rotulo[0].toUpperCase()}${rotulo.slice(1)} inválido` });
      return z.NEVER;
    }
    return n;
  });
const inteiro = (max: number) =>
  z.string().optional().transform((v, ctx) => {
    const d = somenteDigitos(v ?? "");
    if (!d) return null;
    const n = Number(d);
    if (n > max) { ctx.addIssue({ code: "custom", message: `Máximo ${max}` }); return z.NEVER; }
    return n;
  });
const digitosFiscais = (valido: (v: string) => boolean, msg: string) =>
  z.string().optional().transform((v) => somenteDigitos(v ?? "") || null).refine((v) => !v || valido(v), msg);
const ativo = z.string().optional().transform((v) => v === "on");

const ESQUEMAS = {
  servicos_catalogo: z.object({
    nome: z.string().trim().min(2, "Informe o nome do serviço").max(200),
    valor: decimal("o valor", true),
    tempo_minutos: inteiro(100_000),
    explicacao: z.string().optional().transform((v) => (v?.trim() ? v.trim() : null)).refine((v) => !v || v.length <= 500, "Até 500 caracteres"),
    grupo: texto.refine((v) => !v || v.length <= 60, "Até 60 caracteres"),
    subgrupo: texto.refine((v) => !v || v.length <= 60, "Até 60 caracteres"),
    ativo,
  }).refine((d) => !d.subgrupo || d.grupo, { message: "Escolha o grupo do subgrupo", path: ["grupo"] }),
  pecas: z.object({
    codigo: texto,
    descricao: z.string().trim().min(2, "Informe a descrição da peça").max(200),
    marca: texto,
    custo: decimal("o custo", true),
    preco_venda: decimal("o preço de venda"),
    estoque_minimo: decimal("o estoque mínimo").transform((v) => v ?? 0),
    ncm: digitosFiscais(validarNcm, "NCM tem 8 dígitos (ex.: 8708.30.90)"),
    cest: digitosFiscais(validarCest, "CEST tem 7 dígitos"),
    origem: z.string().optional().transform((v) => (v?.trim() ? Number(v) : null))
      .refine((v) => v == null || (Number.isInteger(v) && v >= 0 && v <= 8), "Escolha a origem"),
    cfop: digitosFiscais(validarCfop, "CFOP começa com 5 ou 6 e tem 4 dígitos"),
    cst_csosn: digitosFiscais((v) => /^\d{2,3}$/.test(v), "CST (2 dígitos) ou CSOSN (3 dígitos)"),
    unidade: z.string().optional().transform((v) => (v ?? "").trim().toUpperCase() || null)
      .refine((v) => !v || /^[A-Z0-9]{1,6}$/.test(v), "Até 6 letras (ex.: UN, PC, KIT, L)"),
    gtin: digitosFiscais(validarGtin, "Código de barras (GTIN/EAN) inválido"),
    ativo,
  }),
  fornecedores: z.object({
    nome: z.string().trim().min(2, "Informe o nome do fornecedor").max(200),
    contato: texto,
    telefone: texto.transform((v) => (v ? somenteDigitos(v) : null))
      .refine((v) => !v || (v.length >= 10 && v.length <= 13), "Telefone inválido (inclua o DDD)"),
    email: texto.refine((v) => !v || z.email().safeParse(v).success, "E-mail inválido"),
    prazo_medio_dias: inteiro(365),
    observacoes: texto,
    ativo,
  }),
} as const;

export type TabelaCatalogo = keyof typeof ESQUEMAS;

const ROTAS: Record<TabelaCatalogo, string> = {
  servicos_catalogo: "/ajustes/servicos",
  pecas: "/ajustes/pecas",
  fornecedores: "/ajustes/fornecedores",
};

const DUPLICADO: Record<TabelaCatalogo, string> = {
  servicos_catalogo: "Já existe um serviço com este nome.",
  pecas: "Já existe uma peça com este código.",
  fornecedores: "Já existe um fornecedor com este nome.",
};

async function exigirEditor() {
  const sessao = await exigirPerfil();
  if (!podeEditarCadastros(sessao.perfil.papel)) throw new Error("Você não tem permissão para esta ação.");
  return sessao;
}

export async function salvarCatalogo(tabela: TabelaCatalogo, id: string | null, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirEditor();
  const valores = lerForm(formData);
  const r = ESQUEMAS[tabela].safeParse(valores);
  if (!r.success) return errosDoZod(r.error, valores);
  const { error } = id
    ? await supabase.from(tabela).update(r.data).eq("id", id)
    : await supabase.from(tabela).insert({ ...r.data, oficina_id: perfil.oficina_id });
  if (error) return { erro: mensagemErroBanco(error, { duplicado: DUPLICADO[tabela] }), valores };
  revalidatePath(ROTAS[tabela]);
  redirect(ROTAS[tabela]);
}

export async function excluirCatalogo(tabela: TabelaCatalogo, id: string, _: EstadoForm): Promise<EstadoForm> {
  const { supabase } = await exigirEditor();
  const { error } = await supabase.from(tabela).delete().eq("id", id);
  if (error) {
    return {
      erro: mensagemErroBanco(error, {
        vinculado: "Este cadastro já foi usado em cotações. Desmarque “Ativo” para escondê-lo em vez de excluir.",
      }),
    };
  }
  revalidatePath(ROTAS[tabela]);
  redirect(ROTAS[tabela]);
}

/** Cadastra os serviços mais comuns por grupo (sem preço). Não mexe nos que já existem. */
export async function carregarCatalogoPadrao(): Promise<{ erro?: string; inseridos?: number }> {
  const { supabase, perfil } = await exigirEditor();
  const { CATALOGO_PADRAO } = await import("@/lib/diagnostico");
  const { data, error } = await supabase
    .from("servicos_catalogo")
    .upsert(
      CATALOGO_PADRAO.map((s) => ({ oficina_id: perfil.oficina_id, nome: s.nome, grupo: s.grupo, subgrupo: s.subgrupo, tempo_minutos: s.tempo_minutos, valor: 0 })),
      { onConflict: "oficina_id,nome", ignoreDuplicates: true },
    )
    .select("id");
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath("/ajustes/servicos");
  return { inseridos: data?.length ?? 0 };
}
