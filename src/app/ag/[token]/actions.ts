"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { agendarPush } from "@/lib/push";

/** Resposta do cliente pelo link do agendamento (confirmar ou desmarcar). */
export async function responderAgendamento(token: string, confirmar: boolean): Promise<{ erro?: string }> {
  if (!z.uuid().safeParse(token).success) return { erro: "Link inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("responder_agendamento", { p_token: token, p_confirmar: confirmar });
  if (error) return { erro: error.message };
  agendarPush();
  revalidatePath(`/ag/${token}`);
  return {};
}
