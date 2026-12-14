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
  valores.notificar_status = notificar_status.join(",");
  valores.notificar_email = notificar_email ? "on" : "";
  valores.exigir_revisao_final = exigir_revisao_final ? "on" : "";
  valores.resumo_diario = resumo_diario ? "on" : "";
  const { error } = await supabase.from("oficinas")
    .update({ ...r.data, notificar_status, notificar_email, logo, cor_marca, exigir_revisao_final, resumo_diario, alerta_desconto_pct })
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
