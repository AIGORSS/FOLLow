"use server";

import { revalidatePath } from "next/cache";
import { agendarEmails } from "@/lib/notificacoes-email";
import { agendarPush } from "@/lib/push";
import { redirect } from "next/navigation";
import { z } from "zod";
import { esquemaDadosOrcamento, type DadosOrcamento } from "@/lib/orcamento";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";

async function exigirEditor() {
  const sessao = await exigirPerfil();
  if (!podeEditarCadastros(sessao.perfil.papel)) throw new Error("Você não tem permissão para esta ação.");
  return sessao;
}

const rota = (atendimentoId: string, orcamentoId?: string) =>
  orcamentoId ? `/atendimentos/${atendimentoId}/orcamento/${orcamentoId}` : `/atendimentos/${atendimentoId}`;

export async function criarOrcamento(atendimentoId: string): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirEditor();
  if (!z.uuid().safeParse(atendimentoId).success) return { erro: "Atendimento inválido." };
  const { data, error } = await supabase
    .from("orcamentos")
    .insert({ oficina_id: perfil.oficina_id, atendimento_id: atendimentoId, criado_por: perfil.id })
    .select("id")
    .single();
  if (error) {
    return { erro: mensagemErroBanco(error, { duplicado: "Já existe um orçamento em aberto neste atendimento." }) };
  }
  revalidatePath(rota(atendimentoId));
  redirect(rota(atendimentoId, data.id));
}

function validar(dados: DadosOrcamento) {
  const r = esquemaDadosOrcamento.safeParse(dados);
  if (r.success) return { dados: r.data };
  return { erro: r.error.issues[0]?.message ?? "Dados do orçamento inválidos." };
}

export async function salvarOrcamento(id: string, dados: DadosOrcamento): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const v = validar(dados);
  if (v.erro) return { erro: v.erro };
  const { error } = await supabase.rpc("salvar_orcamento", { p_id: id, p_dados: v.dados });
  if (error) return { erro: mensagemErroBanco(error) };
  return {};
}

export async function enviarOrcamento(id: string, atendimentoId: string, dados: DadosOrcamento): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const v = validar(dados);
  if (v.erro) return { erro: v.erro };
  if (!v.dados!.itens.length) return { erro: "Inclua pelo menos um item antes de enviar." };
  const salvo = await supabase.rpc("salvar_orcamento", { p_id: id, p_dados: v.dados });
  if (salvo.error) return { erro: mensagemErroBanco(salvo.error) };
  const { error } = await supabase.from("orcamentos").update({ status: "enviado" }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath(rota(atendimentoId));
  redirect(`${rota(atendimentoId, id)}?enviado=1`);
}

export async function excluirOrcamento(id: string, atendimentoId: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const { error } = await supabase.from("orcamentos").delete().eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath(rota(atendimentoId));
  redirect(rota(atendimentoId));
}

export async function novaVersao(id: string, atendimentoId: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const { data, error } = await supabase.rpc("nova_versao_orcamento", { p_id: id });
  if (error) return { erro: mensagemErroBanco(error, { duplicado: "Já existe um orçamento em aberto neste atendimento." }) };
  revalidatePath(rota(atendimentoId));
  redirect(rota(atendimentoId, data as string));
}

export async function registrarResposta(
  id: string, atendimentoId: string, resposta: { aprovados: string[]; nome: string; motivo: string; lembrar?: string[] },
): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const r = z.object({
    aprovados: z.array(z.uuid()).max(200),
    nome: z.string().trim().min(2, "Informe quem respondeu").max(120),
    motivo: z.string().trim().max(1000),
    lembrar: z.array(z.uuid()).max(200).default([]),
  }).safeParse(resposta);
  if (!r.success) return { erro: r.error.issues[0].message };
  const { error } = await supabase.rpc("registrar_resposta_orcamento", {
    p_id: id, p_aprovados: r.data.aprovados, p_nome: r.data.nome, p_motivo: r.data.motivo || null, p_lembrar: r.data.lembrar,
  });
  if (error) return { erro: mensagemErroBanco(error) };
  await agendarEmails();
  agendarPush();
  revalidatePath(rota(atendimentoId));
  revalidatePath(rota(atendimentoId, id));
  return {};
}
