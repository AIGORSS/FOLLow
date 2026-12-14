"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Cliente assina o check-list pelo link (sem login). Registra IP e aparelho. */
export async function assinarPeloLink(
  token: string, versao: string, nome: string, assinatura: string, comentario = "",
): Promise<{ erro?: string }> {
  if (!z.uuid().safeParse(token).success) return { erro: "Link inválido." };
  if (!assinatura.startsWith("data:image/png;base64,") || assinatura.length > 400_000) return { erro: "Assinatura inválida." };
  const texto = comentario.trim();
  if (texto.length > 1000) return { erro: "O comentário pode ter até 1000 caracteres." };
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim().slice(0, 100) || null;
  const agente = (h.get("user-agent") ?? "").slice(0, 400) || null;
  const supabase = await createClient();
  const { error } = await supabase.rpc("assinar_checklist_remoto", {
    p_token: token, p_versao: versao, p_nome: nome, p_assinatura: assinatura, p_ip: ip, p_agente: agente, p_comentario: texto || null,
  });
  if (error) return { erro: error.message || "Não foi possível registrar a assinatura." };
  return {};
}
