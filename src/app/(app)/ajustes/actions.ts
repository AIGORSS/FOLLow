"use server";

import { revalidatePath } from "next/cache";
import { STATUS_NOTIFICAVEIS } from "@/lib/notificacoes";
import { redirect } from "next/navigation";
import { z } from "zod";
import { textoParaItensModelo } from "@/lib/checklist";
import { lerDecimal } from "@/lib/orcamento";
import { lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco } from "@/lib/sessao";
import type { EstadoForm, StatusAtendimento } from "@/lib/tipos";
import { somenteDigitos, validarCNPJ } from "@/lib/validacao";
import { normalizarChavePix, type TipoChavePix } from "@/lib/pix";
import { REGIMES, UFS, usaCsosn, validarIbge, validarItemLc116, type RegimeTributario } from "@/lib/fiscal";

async function exigirAdmin() {
  const sessao = await exigirPerfil();
  if (sessao.perfil.papel !== "admin") throw new Error("Apenas administradores.");
  return sessao;
}

const esquemaOficina = z.object({
  nome: z.string().trim().min(2, "Informe o nome da oficina"),
  cnpj: z.string().trim().transform(somenteDigitos).refine((v) => !v || validarCNPJ(v), "CNPJ inválido").transform((v) => v || null),
  telefone: z.string().trim().transform(somenteDigitos)
    .refine((v) => !v || (v.length >= 10 && v.length <= 13), "Telefone inválido (inclua o DDD)").transform((v) => v || null),
  email: z.string().trim().refine((v) => !v || z.email().safeParse(v).success, "E-mail inválido").transform((v) => v || null),
  endereco: z.string().trim().max(300).transform((v) => v || null),
  margem_pecas: z.string().transform((v, ctx) => {
    const n = lerDecimal(v);
    if (n == null || n < 0 || n > 1000) { ctx.addIssue({ code: "custom", message: "Margem entre 0 e 1000%" }); return z.NEVER; }
    return n;
  }),
  validade_orcamento_dias: z.string().transform((v, ctx) => {
    const n = Number(v.replace(/\D/g, ""));
    if (!v.trim() || n < 1 || n > 90) { ctx.addIssue({ code: "custom", message: "Entre 1 e 90 dias" }); return z.NEVER; }
    return n;
  }),
  garantia_dias: z.string().transform((v, ctx) => {
    const n = Number(v.replace(/\D/g, ""));
    if (!v.trim() || n < 0 || n > 3650) { ctx.addIssue({ code: "custom", message: "Entre 0 e 3650 dias" }); return z.NEVER; }
    return n;
  }),
  revisao_meses: z.string().transform((v, ctx) => {
    const n = Number(v.replace(/\D/g, ""));
    if (!v.trim() || n < 0 || n > 36) { ctx.addIssue({ code: "custom", message: "Entre 0 e 36 meses" }); return z.NEVER; }
    return n;
  }),
  revisao_km: z.string().transform((v, ctx) => {
    const n = Number(v.replace(/\D/g, ""));
    if (!v.trim() || n < 0 || n > 100000) { ctx.addIssue({ code: "custom", message: "Entre 0 e 100.000 km" }); return z.NEVER; }
    return n;
  }),
  meta_faturamento_mensal: z.string().transform((v, ctx) => {
    if (!v.replace(/[R$\s]/g, "")) return null;
    const n = lerDecimal(v);
    if (n == null || n <= 0 || n > 100000000) { ctx.addIssue({ code: "custom", message: "Valor inválido (deixe vazio para não usar meta)" }); return z.NEVER; }
    return n;
  }),
});

export async function salvarOficina(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirAdmin();
  const valores = lerForm(formData);
  const r = esquemaOficina.safeParse({
    nome: "", cnpj: "", telefone: "", email: "", endereco: "", margem_pecas: "", validade_orcamento_dias: "", garantia_dias: "", revisao_meses: "6", revisao_km: "10000", meta_faturamento_mensal: "", ...valores,
  });
  if (!r.success) {
    const campos: Record<string, string> = {};
    r.error.issues.forEach((i) => { campos[String(i.path[0])] ??= i.message; });
    return { erro: "Corrija os campos destacados.", campos, valores };
  }
  const permitidos = new Set(STATUS_NOTIFICAVEIS.map((s) => s.status));
  const notificar_status = [...new Set(formData.getAll("notificar_status").map(String))].filter((s) => permitidos.has(s as StatusAtendimento));
  const notificar_email = formData.get("notificar_email") === "on";
  const exigir_revisao_final = formData.get("exigir_revisao_final") === "on";
  const resumo_diario = formData.get("resumo_diario") === "on";
  const textoDesconto = (valores.alerta_desconto_pct ?? "15").trim();
  const alerta_desconto_pct = /^\d{1,3}$/.test(textoDesconto) ? Number(textoDesconto) : NaN;
  if (!(alerta_desconto_pct >= 0 && alerta_desconto_pct <= 100)) {
    return { erro: "Corrija os campos destacados.", campos: { alerta_desconto_pct: "Use um número de 0 a 100" }, valores };
  }
  const logo = (valores.logo ?? "").trim() || null;
  if (logo && (logo.length > 300000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo))) {
    return { erro: "Logo inválido. Use uma imagem PNG ou JPG.", campos: { logo: "Imagem inválida" }, valores };
  }
  const cor_marca = /^#[0-9a-fA-F]{6}$/.test(valores.cor_marca ?? "") ? valores.cor_marca.toLowerCase() : null;

  // Pix no link do cliente
  const tiposPix: TipoChavePix[] = ["cpf", "cnpj", "telefone", "email", "aleatoria"];
  const pix_tipo = tiposPix.includes(valores.pix_tipo as TipoChavePix) ? (valores.pix_tipo as TipoChavePix) : null;
  const textoChave = (valores.pix_chave ?? "").trim();
  const pix_chave = pix_tipo && textoChave ? normalizarChavePix(pix_tipo, textoChave) : null;
  if (pix_tipo && textoChave && !pix_chave) {
    return { erro: "Corrija os campos destacados.", campos: { pix_chave: "Chave inválida para o tipo escolhido" }, valores };
  }
  if (!pix_tipo && textoChave) {
    return { erro: "Corrija os campos destacados.", campos: { pix_tipo: "Escolha o tipo da chave" }, valores };
  }
  const pix_nome = (valores.pix_nome ?? "").trim().slice(0, 60) || null;
  const pix_cidade = (valores.pix_cidade ?? "").trim().slice(0, 60) || null;

  // Lembrete automático de revisão
  const lembrete_revisao_auto = formData.get("lembrete_revisao_auto") === "on";
  const textoDias = (valores.lembrete_revisao_dias ?? "7").trim();
  const lembrete_revisao_dias = /^\d{1,2}$/.test(textoDias) ? Number(textoDias) : NaN;
  if (!(lembrete_revisao_dias >= 0 && lembrete_revisao_dias <= 30)) {
    return { erro: "Corrija os campos destacados.", campos: { lembrete_revisao_dias: "Use um número de 0 a 30" }, valores };
  }
  valores.lembrete_revisao_auto = lembrete_revisao_auto ? "on" : "";
  valores.notificar_status = notificar_status.join(",");
  valores.notificar_email = notificar_email ? "on" : "";
  valores.exigir_revisao_final = exigir_revisao_final ? "on" : "";
  valores.resumo_diario = resumo_diario ? "on" : "";
  const { error } = await supabase.from("oficinas")
    .update({
      ...r.data, notificar_status, notificar_email, logo, cor_marca, exigir_revisao_final, resumo_diario, alerta_desconto_pct,
      pix_tipo: pix_chave ? pix_tipo : null, pix_chave, pix_nome, pix_cidade, lembrete_revisao_auto, lembrete_revisao_dias,
    })
    .eq("id", perfil.oficina_id);
  if (error) return { erro: mensagemErroBanco(error), valores };
  revalidatePath("/", "layout");
  return { sucesso: "Dados da oficina salvos.", valores };
}

export async function salvarModelo(id: string | null, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirAdmin();
  const valores = lerForm(formData);
  const nome = (valores.nome ?? "").trim();
  const itens = textoParaItensModelo(valores.itens ?? "");
  const padrao = valores.padrao === "on";
  const tipoVeiculo = ["carro", "moto", "utilitario"].includes(valores.tipo_veiculo ?? "") ? valores.tipo_veiculo : null;
  const campos: Record<string, string> = {};
  if (nome.length < 2) campos.nome = "Informe o nome do modelo";
  if (itens.length === 0) campos.itens = "Inclua pelo menos um item";
  if (itens.length > 300) campos.itens = "Máximo de 300 itens";
  if (Object.keys(campos).length) return { erro: "Corrija os campos destacados.", campos, valores };

  if (padrao) {
    await supabase.from("checklist_modelos").update({ padrao: false }).eq("oficina_id", perfil.oficina_id).neq("id", id ?? "00000000-0000-0000-0000-000000000000");
  }
  const dados = { nome, itens, tipo_veiculo: tipoVeiculo, ...(padrao ? { padrao: true } : {}) };
  const { error } = id
    ? await supabase.from("checklist_modelos").update(dados).eq("id", id)
    : await supabase.from("checklist_modelos").insert({ ...dados, oficina_id: perfil.oficina_id });
  if (error) return { erro: mensagemErroBanco(error, { duplicado: "Já existe um modelo com este nome." }), valores };
  revalidatePath("/ajustes/modelos");
  redirect("/ajustes/modelos");
}

export async function excluirModelo(id: string, _: EstadoForm): Promise<EstadoForm> {
  const { supabase } = await exigirAdmin();
  const { data: modelo } = await supabase.from("checklist_modelos").select("padrao").eq("id", id).maybeSingle();
  if (modelo?.padrao) return { erro: "Defina outro modelo como padrão antes de excluir este." };
  const { error } = await supabase.from("checklist_modelos").delete().eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath("/ajustes/modelos");
  redirect("/ajustes/modelos");
}

// ---------------------------------------------------------------------------
// Dados fiscais (NFS-e de serviços e NF-e de peças)
// ---------------------------------------------------------------------------
const opcional = (max: number, msg = `Até ${max} caracteres`) =>
  z.string().optional().transform((v) => (v?.trim() ? v.trim() : null)).refine((v) => !v || v.length <= max, msg);
const digitos = (re: RegExp, msg: string) =>
  z.string().optional().transform((v) => somenteDigitos(v ?? "") || null).refine((v) => !v || re.test(v), msg);

const esquemaFiscal = z.object({
  razao_social: opcional(150),
  inscricao_estadual: z.string().optional().transform((v) => {
    const t = (v ?? "").trim().toUpperCase();
    if (!t) return null;
    return t === "ISENTO" ? t : somenteDigitos(t);
  }).refine((v) => !v || /^([0-9]{2,14}|ISENTO)$/.test(v), "Use só números (ou ISENTO)"),
  inscricao_municipal: opcional(20).refine((v) => !v || /^[0-9A-Za-z./-]+$/.test(v), "Use números, letras, ponto, barra ou hífen"),
  regime_tributario: z.string().optional().transform((v) => v || null)
    .refine((v) => !v || REGIMES.some((r) => r.valor === v), "Escolha o regime"),
  cnae: digitos(/^\d{7}$/, "CNAE tem 7 dígitos (ex.: 4520-0/01)"),
  cep: digitos(/^\d{8}$/, "CEP tem 8 dígitos"),
  logradouro: opcional(120),
  numero: opcional(20),
  complemento: opcional(60),
  bairro: opcional(60),
  municipio: opcional(60),
  uf: z.string().optional().transform((v) => (v ?? "").trim().toUpperCase() || null).refine((v) => !v || v in UFS, "UF inválida"),
  codigo_ibge: digitos(/^[1-5]\d{6}$/, "Código IBGE tem 7 dígitos"),
  nfse_item_lc116: z.string().optional().transform((v) => {
    const d = somenteDigitos(v ?? "");
    return d.length === 4 ? `${d.slice(0, 2)}.${d.slice(2)}` : d || null;
  }).refine((v) => !v || validarItemLc116(v), "Use o formato 14.01"),
  nfse_codigo_tributacao: digitos(/^\d{6}$/, "Código de tributação nacional tem 6 dígitos (ex.: 14.01.01)"),
  nfse_nbs: digitos(/^\d{9}$/, "NBS tem 9 dígitos (ex.: 1.2001.31.00)"),
  nfse_aliquota_iss: z.string().optional().transform((v, ctx) => {
    if (!v?.trim()) return null;
    const n = lerDecimal(v);
    if (n == null || n < 0 || n > 5) { ctx.addIssue({ code: "custom", message: "Use de 0 a 5 (%)" }); return z.NEVER; }
    return n;
  }),
  nfse_iss_retido: z.string().optional().transform((v) => v === "on"),
  nfe_cfop_interno: digitos(/^5\d{3}$/, "CFOP dentro do estado começa com 5"),
  nfe_cfop_externo: digitos(/^6\d{3}$/, "CFOP fora do estado começa com 6"),
  nfe_cst_csosn: digitos(/^\d{2,3}$/, "Escolha o CST/CSOSN"),
  nfe_serie: z.string().optional().transform((v, ctx) => {
    const n = Number(somenteDigitos(v ?? "") || "1");
    if (n > 999) { ctx.addIssue({ code: "custom", message: "Série de 0 a 999" }); return z.NEVER; }
    return n;
  }),
  nfe_proximo_numero: z.string().optional().transform((v, ctx) => {
    const n = Number(somenteDigitos(v ?? "") || "1");
    if (n < 1 || n > 999_999_999) { ctx.addIssue({ code: "custom", message: "Número inválido" }); return z.NEVER; }
    return n;
  }),
  ambiente: z.enum(["homologacao", "producao"]).catch("homologacao"),
}).superRefine((d, ctx) => {
  if (d.codigo_ibge && !validarIbge(d.codigo_ibge, d.uf)) {
    ctx.addIssue({ code: "custom", path: ["codigo_ibge"], message: "Código IBGE não é desta UF" });
  }
  if (d.nfe_cst_csosn && d.regime_tributario && usaCsosn(d.regime_tributario as RegimeTributario) !== (d.nfe_cst_csosn.length === 3)) {
    ctx.addIssue({ code: "custom", path: ["nfe_cst_csosn"], message: usaCsosn(d.regime_tributario as RegimeTributario) ? "No Simples use CSOSN (3 dígitos)" : "Fora do Simples use CST (2 dígitos)" });
  }
});

export async function salvarFiscal(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirAdmin();
  const valores = lerForm(formData);
  valores.nfse_iss_retido = formData.get("nfse_iss_retido") === "on" ? "on" : "";
  const r = esquemaFiscal.safeParse(valores);
  if (!r.success) {
    const campos: Record<string, string> = {};
    r.error.issues.forEach((i) => { campos[String(i.path[0])] ??= i.message; });
    return { erro: "Corrija os campos destacados.", campos, valores };
  }
  const { error } = await supabase.from("fiscal_oficinas")
    .upsert({ oficina_id: perfil.oficina_id, ...r.data }, { onConflict: "oficina_id" });
  if (error) return { erro: mensagemErroBanco(error), valores };
  revalidatePath("/ajustes/fiscal");
  return { sucesso: "Dados fiscais salvos.", valores };
}
