"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Avaliação do cliente depois da entrega (nota de 0 a 10 e comentário opcional). */
export async function responderPesquisa(token: string, nota: number, comentario: string): Promise<{ erro?: string }> {
  const r = z.object({
    token: z.uuid(),
    nota: z.number().int().min(0).max(10),
    comentario: z.string().max(1000, "Comentário muito longo (até 1000 caracteres)."),
  }).safeParse({ token, nota, comentario });
  if (!r.success) return { erro: r.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("responder_pesquisa", { p_token: token, p_nota: nota, p_comentario: comentario.trim() || null });
  if (error) return { erro: error.message };
  revalidatePath(`/a/${token}`);
  return {};
}

async function origemCliente() {
  const h = await headers();
  return {
    ip: (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim().slice(0, 100) || null,
    agente: (h.get("user-agent") ?? "").slice(0, 400) || null,
  };
}

/** Cliente autoriza outra pessoa a retirar o veículo (nome + documento). Nome vazio cancela. */
export async function autorizarRetirada(token: string, nome: string, documento: string): Promise<{ erro?: string }> {
  const r = z.object({
    token: z.uuid(),
    nome: z.string().trim().max(120, "Nome muito longo."),
    documento: z.string().trim().max(40, "Documento inválido."),
  }).safeParse({ token, nome, documento });
  if (!r.success) return { erro: r.error.issues[0].message };
  const { ip, agente } = await origemCliente();
  const supabase = await createClient();
  const { error } = await supabase.rpc("autorizar_retirada", {
    p_token: token, p_nome: r.data.nome, p_documento: r.data.documento, p_ip: ip, p_agente: agente,
  });
  if (error) return { erro: error.message };
  revalidatePath(`/a/${token}`);
  return {};
}

/** Cliente confirma que recebeu o veículo (registra nome, data/hora, IP e aparelho). */
export async function confirmarRecebimento(token: string, nome: string): Promise<{ erro?: string }> {
  const r = z.object({ token: z.uuid(), nome: z.string().trim().min(2, "Informe seu nome.").max(120, "Nome muito longo.") })
    .safeParse({ token, nome });
  if (!r.success) return { erro: r.error.issues[0].message };
  const { ip, agente } = await origemCliente();
  const supabase = await createClient();
  const { error } = await supabase.rpc("confirmar_recebimento", { p_token: token, p_nome: r.data.nome, p_ip: ip, p_agente: agente });
  if (error) return { erro: error.message };
  revalidatePath(`/a/${token}`);
  return {};
}

/** Cliente avisa que pagou pelo Pix do link. A oficina confere no extrato e registra o pagamento. */
export async function informarPix(token: string): Promise<{ erro?: string }> {
  if (!z.uuid().safeParse(token).success) return { erro: "Link inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("pix_informar_pagamento", { p_token: token });
  if (error) return { erro: "Não foi possível avisar a oficina agora. Tente de novo ou fale com ela pelo WhatsApp." };
  revalidatePath(`/a/${token}`);
  return {};
}
