"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { configurarWebhook } from "@/lib/asaas";
import { origemAtual } from "@/lib/origem";

export async function resolverAlerta(id: number): Promise<void> {
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const supabase = await createClient();
  await supabase.rpc("plataforma_alerta_resolver", { p_id: id });
  revalidatePath("/plataforma", "layout");
}

/** Liga (ou conserta) o aviso de pagamentos do Asaas para este site. */
export async function ligarWebhookAsaas(): Promise<{ ok: boolean; texto: string }> {
  const supabase = await createClient();
  const { data: ehAdmin } = await supabase.rpc("eh_admin_plataforma");
  if (ehAdmin !== true) return { ok: false, texto: "Você não administra a plataforma." };
  const { data: u } = await supabase.auth.getUser();
  try {
    const r = await configurarWebhook(await origemAtual(), u.user?.email ?? null);
    return { ok: true, texto: r === "criado" ? "Aviso de pagamentos ligado no Asaas." : "Aviso de pagamentos atualizado no Asaas." };
  } catch (e) {
    return { ok: false, texto: e instanceof Error ? e.message : String(e) };
  }
}
