"use server";

import { revalidatePath } from "next/cache";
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
