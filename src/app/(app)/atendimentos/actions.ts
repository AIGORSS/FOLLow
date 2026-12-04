"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { esquemaDadosChecklist, itensDoModelo, type DadosChecklist } from "@/lib/checklist";
import { lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { EstadoForm, ModeloChecklist } from "@/lib/tipos";

const BUCKET = "checklists";
const VALIDADE_LINK_SEG = 60 * 60 * 24 * 30; // 30 dias

async function exigirEditor() {
  const sessao = await exigirPerfil();
  if (!podeEditarCadastros(sessao.perfil.papel)) throw new Error("Você não tem permissão para esta ação.");
  return sessao;
}

export async function criarAtendimento(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirEditor();
  const valores = lerForm(formData);
  const r = z
    .object({
      veiculo_id: z.uuid("Selecione o veículo"),
      modelo_id: z.uuid("Selecione o modelo de check-list"),
      relato_cliente: z.string().trim().max(2000).optional(),
    })
    .safeParse(valores);
  if (!r.success) {
    const campos: Record<string, string> = {};
    r.error.issues.forEach((i) => { campos[String(i.path[0])] ??= i.message; });
    return { erro: "Corrija os campos destacados.", campos, valores };
  }

  const [{ data: veiculo }, { data: modelo }] = await Promise.all([
    supabase.from("veiculos").select("id, cliente_id, km_atual").eq("id", r.data.veiculo_id).maybeSingle(),
    supabase.from("checklist_modelos").select("id, nome, itens").eq("id", r.data.modelo_id).maybeSingle(),
  ]);
  if (!veiculo) return { erro: "Veículo não encontrado.", valores };
  if (!modelo) return { erro: "Modelo de check-list não encontrado.", valores };

  const { data: atendimento, error } = await supabase
    .from("atendimentos")
    .insert({
      oficina_id: perfil.oficina_id,
      cliente_id: veiculo.cliente_id,
      veiculo_id: veiculo.id,
      relato_cliente: r.data.relato_cliente || null,
      criado_por: perfil.id,
    })
    .select("id")
    .single();
  if (error) return { erro: mensagemErroBanco(error), valores };

  const { error: erroChecklist } = await supabase.from("checklists").insert({
    oficina_id: perfil.oficina_id,
    atendimento_id: atendimento.id,
    tipo: "entrada",
    modelo_nome: modelo.nome,
    km: veiculo.km_atual,
    itens: itensDoModelo(modelo as ModeloChecklist),
  });
  if (erroChecklist) return { erro: mensagemErroBanco(erroChecklist), valores };

  revalidatePath("/atendimentos");
  redirect(`/atendimentos/${atendimento.id}/checklist`);
}

export async function salvarChecklist(id: string, dados: DadosChecklist): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const r = esquemaDadosChecklist.safeParse(dados);
  if (!r.success) return { erro: "Dados do check-list inválidos." };
  const { error } = await supabase.from("checklists").update(r.data).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  return {};
}

export async function registrarFoto(checklistId: string, path: string): Promise<{ erro?: string; id?: string; url?: string }> {
  const { supabase, perfil } = await exigirEditor();
  if (!path.startsWith(`${perfil.oficina_id}/${checklistId}/`)) return { erro: "Caminho de arquivo inválido." };
  const { data, error } = await supabase
    .from("checklist_fotos")
    .insert({ oficina_id: perfil.oficina_id, checklist_id: checklistId, path })
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { erro: mensagemErroBanco(error) };
  }
  const { data: assinada } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  return { id: data.id, url: assinada?.signedUrl };
}

export async function removerFoto(fotoId: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const { data: foto } = await supabase.from("checklist_fotos").select("path").eq("id", fotoId).maybeSingle();
  if (!foto) return { erro: "Foto não encontrada." };
  const { error } = await supabase.from("checklist_fotos").delete().eq("id", fotoId);
  if (error) return { erro: mensagemErroBanco(error) };
  await supabase.storage.from(BUCKET).remove([foto.path]);
  return {};
}

/** Gera URLs temporárias (30 dias) das fotos e da assinatura para a página pública. */
async function renovarUrlsPublicas(supabase: Awaited<ReturnType<typeof exigirPerfil>>["supabase"], checklistId: string) {
  const [{ data: checklist }, { data: fotos }] = await Promise.all([
    supabase.from("checklists").select("assinatura_path").eq("id", checklistId).single(),
    supabase.from("checklist_fotos").select("path, legenda").eq("checklist_id", checklistId).order("created_at"),
  ]);
  const caminhos = [...(fotos ?? []).map((f) => f.path), ...(checklist?.assinatura_path ? [checklist.assinatura_path] : [])];
  const { data: assinadas, error } = caminhos.length
    ? await supabase.storage.from(BUCKET).createSignedUrls(caminhos, VALIDADE_LINK_SEG)
    : { data: [], error: null };
  if (error) return { erro: error.message };

  const urlDe = (p: string) => assinadas?.find((a) => a.path === p)?.signedUrl ?? null;
  const urls = {
    fotos: (fotos ?? []).map((f) => ({ url: urlDe(f.path), legenda: f.legenda })).filter((f) => f.url),
    assinatura: checklist?.assinatura_path ? urlDe(checklist.assinatura_path) : null,
  };
  const expira = new Date(Date.now() + (VALIDADE_LINK_SEG - 3600) * 1000).toISOString();
  const { error: erroUpd } = await supabase
    .from("checklists")
    .update({ urls_publicas: urls, urls_expiram_em: expira })
    .eq("id", checklistId);
  return erroUpd ? { erro: erroUpd.message } : {};
}

export async function finalizarChecklist(
  id: string,
  dados: DadosChecklist,
  assinatura: { assinado_por: string; assinatura_path: string },
): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirEditor();
  const r = esquemaDadosChecklist.safeParse(dados);
  if (!r.success) return { erro: "Dados do check-list inválidos." };
  if (r.data.km == null) return { erro: "Informe a quilometragem antes de finalizar." };
  const nome = assinatura.assinado_por.trim();
  if (nome.length < 2) return { erro: "Informe o nome de quem está assinando." };
  if (!assinatura.assinatura_path.startsWith(`${perfil.oficina_id}/${id}/`)) return { erro: "Assinatura inválida." };

  const { data: checklist, error } = await supabase
    .from("checklists")
    .update({
      ...r.data,
      assinado_por: nome,
      assinatura_path: assinatura.assinatura_path,
      finalizado_em: new Date().toISOString(),
      finalizado_por: perfil.id,
    })
    .eq("id", id)
    .select("atendimento_id, tipo, atendimentos(veiculo_id)")
    .single();
  if (error) return { erro: mensagemErroBanco(error) };

  // Atualiza a quilometragem do veículo se aumentou.
  const veiculoId = (checklist.atendimentos as unknown as { veiculo_id: string } | null)?.veiculo_id;
  if (veiculoId) {
    await supabase.from("veiculos").update({ km_atual: r.data.km }).eq("id", veiculoId).or(`km_atual.is.null,km_atual.lt.${r.data.km}`);
  }

  if (checklist.tipo === "entrada") await renovarUrlsPublicas(supabase, id);
  revalidatePath(`/atendimentos/${checklist.atendimento_id}`);
  redirect(`/atendimentos/${checklist.atendimento_id}?assinado=${checklist.tipo === "saida" ? "saida" : "1"}`);
}

export async function renovarLink(checklistId: string): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const r = await renovarUrlsPublicas(supabase, checklistId);
  revalidatePath("/atendimentos", "layout");
  return r;
}
