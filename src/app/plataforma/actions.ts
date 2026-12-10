"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { agendarPush } from "@/lib/push";
import { avisarDecisao } from "@/lib/acesso-email";
import { origemAtual } from "@/lib/origem";
import type { EstadoForm } from "@/lib/tipos";

/** Libera ou recusa uma oficina e avisa o responsável por e-mail. */
export async function decidirAcesso(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const oficina = String(formData.get("oficina") ?? "");
  const liberar = formData.get("decisao") === "liberar";
  const motivo = String(formData.get("motivo") ?? "").trim().slice(0, 500);
  if (!/^[0-9a-f-]{36}$/i.test(oficina)) return { erro: "Oficina inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("decidir_acesso", {
    p_oficina: oficina, p_liberar: liberar, p_motivo: motivo || undefined,
  });
  if (error) return { erro: error.message === "Sem permissão" ? "Você não administra a plataforma." : error.message };
  revalidatePath("/plataforma");
  agendarPush();

  const r = (data as { oficina_nome: string; responsavel_nome: string | null; responsavel_email: string | null }[])[0];
  const falha = await avisarDecisao(r?.responsavel_email ?? null, {
    oficina: r?.oficina_nome ?? "", nome: r?.responsavel_nome ?? null, liberada: liberar, motivo, origem: await origemAtual(),
  });
  const feito = liberar ? "Oficina liberada." : "Pedido recusado.";
  if (falha) return { sucesso: `${feito} O e-mail para o responsável não saiu (${falha}).` };
  return { sucesso: `${feito} O responsável foi avisado por e-mail.` };
}
