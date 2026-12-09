"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { TipoContato } from "@/lib/pos-venda-dados";

const COLUNA: Record<TipoContato, string> = {
  pesquisa: "pesquisa_enviada_em",
  revisao: "revisao_lembrada_em",
  garantia: "garantia_avisada_em",
  pendencia: "pendencias_lembradas_em",
};

/** Marca o contato de pós-venda como feito (enviado pelo WhatsApp ou dispensado). */
export async function registrarContato(atendimentoId: string, tipo: TipoContato): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };
  if (!z.uuid().safeParse(atendimentoId).success || !(tipo in COLUNA)) return { erro: "Dados inválidos." };
  const { error } = await supabase.from("atendimentos").update({ [COLUNA[tipo]]: new Date().toISOString() }).eq("id", atendimentoId);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath("/pos-venda");
  revalidatePath("/");
  return {};
}
