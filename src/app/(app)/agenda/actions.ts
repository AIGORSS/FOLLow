"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { esquemaAgendamento, diaDe, type StatusAgendamento } from "@/lib/agenda";
import { lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";

async function exigirEditor() {
  const sessao = await exigirPerfil();
  if (!podeEditarCadastros(sessao.perfil.papel)) throw new Error("Você não tem permissão para esta ação.");
  return sessao;
}

function revalidar() {
  revalidatePath("/agenda");
  revalidatePath("/");
}

/** Cria (sem id) ou altera um agendamento. */
export async function salvarAgendamento(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirEditor();
  const valores = lerForm(formData);
  const r = esquemaAgendamento.safeParse(valores);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { erro: "Corrija os campos destacados.", campos, valores };
  }
  const id = valores.id && z.uuid().safeParse(valores.id).success ? valores.id : null;
  const { error } = id
    ? await supabase.from("agendamentos").update(r.data).eq("id", id)
    : await supabase.from("agendamentos").insert({ ...r.data, oficina_id: perfil.oficina_id });
  if (error) return { erro: mensagemErroBanco(error), valores };
  revalidar();
  redirect(`/agenda?dia=${diaDe(r.data.inicio)}${id ? "" : "&criado=1"}`);
}

const MUDANCAS: StatusAgendamento[] = ["agendado", "confirmado", "faltou", "cancelado"];

export async function mudarStatusAgendamento(id: string, status: StatusAgendamento): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  if (!z.uuid().safeParse(id).success || !MUDANCAS.includes(status)) return { erro: "Dados inválidos." };
  const { error } = await supabase
    .from("agendamentos")
    .update({ status, ...(status === "agendado" ? { confirmado_em: null, confirmado_pelo_cliente: false } : {}) })
    .eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidar();
  return {};
}

/** Marca que o lembrete/confirmação foi enviado pelo WhatsApp. */
export async function registrarLembrete(id: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  if (!z.uuid().safeParse(id).success) return { erro: "Dados inválidos." };
  const { error } = await supabase.from("agendamentos").update({ lembrete_enviado_em: new Date().toISOString() }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidar();
  return {};
}

export async function excluirAgendamento(id: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  if (!z.uuid().safeParse(id).success) return { erro: "Dados inválidos." };
  const { error } = await supabase.from("agendamentos").delete().eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidar();
  return {};
}

/** Aceita o pedido feito pela internet: o horário fica confirmado (o cliente já escolheu). */
export async function aceitarPedido(id: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  if (!z.uuid().safeParse(id).success) return { erro: "Dados inválidos." };
  const { data, error } = await supabase
    .from("agendamentos")
    .update({ status: "confirmado", confirmado_pelo_cliente: true, motivo_recusa: null })
    .eq("id", id)
    .eq("status", "solicitado")
    .select("id");
  if (error) return { erro: mensagemErroBanco(error) };
  if (!data?.length) return { erro: "Este pedido já foi respondido ou o cliente desistiu." };
  revalidar();
  return {};
}

/** Recusa o pedido feito pela internet, com o motivo que o cliente vê no link. */
export async function recusarPedido(id: string, motivo: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const m = motivo.trim().slice(0, 300) || null;
  if (!z.uuid().safeParse(id).success) return { erro: "Dados inválidos." };
  const { data, error } = await supabase
    .from("agendamentos")
    .update({ status: "cancelado", motivo_recusa: m })
    .eq("id", id)
    .eq("status", "solicitado")
    .select("id");
  if (error) return { erro: mensagemErroBanco(error) };
  if (!data?.length) return { erro: "Este pedido já foi respondido ou o cliente desistiu." };
  revalidar();
  return {};
}
