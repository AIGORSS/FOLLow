"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { esquemaDespesa, linhasDespesa } from "@/lib/financeiro";
import { lerForm } from "@/lib/esquemas";
import { hojeBrasilia } from "@/lib/relatorios";
import { exigirPerfil, mensagemErroBanco } from "@/lib/sessao";
import { permissoesDe, type Permissao } from "@/lib/permissoes";
import type { EstadoForm } from "@/lib/tipos";

const FORMAS = ["dinheiro", "pix", "debito", "credito", "boleto", "outro"];

async function exigirBalcao(permissao: Permissao = "financeiro") {
  const sessao = await exigirPerfil();
  const p = permissoesDe(sessao.perfil);
  if (!p.financeiro || !p[permissao]) throw new Error("Você não tem permissão para esta ação.");
  return sessao;
}

function atualizar() {
  revalidatePath("/financeiro");
  revalidatePath("/");
}

/** Nova conta a pagar (opcionalmente já paga e/ou repetida por alguns meses). */
export async function criarDespesa(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirBalcao();
  const valores = lerForm(formData);
  const r = esquemaDespesa.safeParse(valores);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { erro: "Corrija os campos destacados.", campos, valores };
  }
  const linhas = linhasDespesa(r.data, hojeBrasilia()).map((l) => ({ ...l, oficina_id: perfil.oficina_id }));
  const { error } = await supabase.from("despesas").insert(linhas);
  if (error) return { erro: mensagemErroBanco(error), valores };
  atualizar();
  redirect(`/financeiro?salvo=${linhas.length}`);
}

/** Marca a despesa como paga (hoje, ou na data informada). */
export async function pagarDespesa(id: string, forma: string, data?: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirBalcao();
  if (!FORMAS.includes(forma)) return { erro: "Forma de pagamento inválida." };
  const dia = data && /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : hojeBrasilia();
  const { error } = await supabase.from("despesas").update({ pago_em: dia, forma }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  atualizar();
  return {};
}

export async function reabrirDespesa(id: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirBalcao();
  const { error } = await supabase.from("despesas").update({ pago_em: null, forma: null }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  atualizar();
  return {};
}

export async function excluirDespesa(id: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirBalcao("excluir");
  const { error } = await supabase.from("despesas").delete().eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  atualizar();
  return {};
}
