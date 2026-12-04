"use server";

import { revalidatePath } from "next/cache";
import { esquemaMovimento, quantidade, variacao } from "@/lib/estoque";
import { lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";

/** Registra entrada, saída ou ajuste (contagem) de uma peça. */
export async function registrarMovimento(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };
  const valores = lerForm(formData);
  const r = esquemaMovimento.safeParse(valores);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { erro: "Corrija os campos destacados.", campos, valores };
  }
  const m = r.data;
  const { data: peca } = await supabase.from("pecas").select("estoque_atual").eq("id", m.peca_id).maybeSingle();
  if (!peca) return { erro: "Peça não encontrada.", valores };
  const delta = variacao(m.tipo, m.quantidade, Number(peca.estoque_atual));
  if (delta == null) return { sucesso: "O saldo já está correto. Nada foi alterado." };

  const { error } = await supabase.from("estoque_movimentos").insert({
    oficina_id: perfil.oficina_id,
    peca_id: m.peca_id,
    tipo: m.tipo,
    quantidade: delta,
    custo_unitario: m.tipo === "entrada" ? m.custo_unitario : null,
    fornecedor_id: m.tipo === "entrada" ? m.fornecedor_id : null,
    observacao: m.observacao,
    origem: "manual",
  });
  if (error) return { erro: mensagemErroBanco(error), valores };
  revalidatePath("/estoque");
  revalidatePath(`/estoque/${m.peca_id}`);
  revalidatePath("/");
  const novo = Number(peca.estoque_atual) + delta;
  return { sucesso: `${m.tipo === "entrada" ? "Entrada registrada" : m.tipo === "saida" ? "Saída registrada" : "Saldo corrigido"}. Saldo: ${quantidade(novo)}.` };
}
