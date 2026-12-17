"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { itensDoModelo } from "@/lib/checklist";
import { lerForm } from "@/lib/esquemas";
import { localParaIso } from "@/lib/os";
import { agendarEmails } from "@/lib/notificacoes-email";
import { agendarPush } from "@/lib/push";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import { permissoesDe } from "@/lib/permissoes";
import type { EstadoForm, ItemChecklist, ModeloChecklist, Pertence, StatusAtendimento } from "@/lib/tipos";

type Resultado = { erro?: string };

async function exigirEditor() {
  const sessao = await exigirPerfil();
  if (!podeEditarCadastros(sessao.perfil.papel)) throw new Error("Você não tem permissão para esta ação.");
  return sessao;
}

const uuid = z.uuid();

/** Atualiza as telas que mostram a OS. */
async function revalidar(atendimentoId?: string) {
  await agendarEmails();
  agendarPush();
  if (atendimentoId) revalidatePath(`/atendimentos/${atendimentoId}`);
  revalidatePath("/patio");
  revalidatePath("/minhas");
  revalidatePath("/");
}

// ------------------------------------------------------------------ Tarefas

export async function acaoTarefa(
  tarefaId: string, acao: "iniciar" | "pausar" | "concluir" | "reabrir",
): Promise<Resultado> {
  const { supabase } = await exigirPerfil();
  if (!uuid.safeParse(tarefaId).success) return { erro: "Tarefa inválida." };
  const funcao = { iniciar: "iniciar_tarefa", pausar: "pausar_tarefa", concluir: "concluir_tarefa", reabrir: "reabrir_tarefa" }[acao];
  if (!funcao) return { erro: "Ação inválida." };
  const { error } = await supabase.rpc(funcao, { p_tarefa: tarefaId });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar();
  return {};
}

/** "Recebi" no painel: conclui a tarefa de peça e, se ela é do catálogo, dá entrada no estoque. */
export async function receberPeca(tarefaId: string): Promise<Resultado> {
  const r = await acaoTarefa(tarefaId, "concluir");
  if (r.erro) return r;
  const { supabase } = await exigirPerfil();
  const { error } = await supabase.rpc("registrar_peca_recebida", { p_tarefa: tarefaId });
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath("/estoque");
  return {};
}

export async function adicionarTarefa(atendimentoId: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirEditor();
  const valores = lerForm(formData);
  const r = z.object({
    descricao: z.string().trim().min(1, "Descreva a tarefa").max(300),
    tipo: z.enum(["servico", "peca"]),
    mecanico_id: z.union([z.uuid(), z.literal("")]).optional(),
  }).safeParse(valores);
  if (!r.success) return { erro: r.error.issues[0].message, valores };
  const { error } = await supabase.from("os_tarefas").insert({
    oficina_id: perfil.oficina_id,
    atendimento_id: atendimentoId,
    descricao: r.data.descricao,
    tipo: r.data.tipo,
    mecanico_id: r.data.mecanico_id || null,
  });
  if (error) return { erro: mensagemErroBanco(error), valores };
  await revalidar(atendimentoId);
  return { sucesso: "Tarefa adicionada." };
}

/** "Preciso de peça": o mecânico (ou o balcão) pede uma peça; vira tarefa de peça a receber. */
export async function solicitarPeca(atendimentoId: string, descricao: string, quantidade: number): Promise<Resultado> {
  const { supabase } = await exigirPerfil();
  if (!uuid.safeParse(atendimentoId).success) return { erro: "Atendimento inválido." };
  const texto = (descricao ?? "").trim();
  if (!texto) return { erro: "Descreva a peça." };
  if (texto.length > 300) return { erro: "Descrição muito longa." };
  if (!Number.isFinite(quantidade) || quantidade <= 0 || quantidade > 9999) return { erro: "Quantidade inválida." };
  const { error } = await supabase.rpc("solicitar_peca", { p_atendimento: atendimentoId, p_descricao: texto, p_quantidade: quantidade });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar(atendimentoId);
  return {};
}

export async function atribuirTarefa(tarefaId: string, mecanicoId: string | null): Promise<Resultado> {
  const { supabase } = await exigirEditor();
  if (mecanicoId && !uuid.safeParse(mecanicoId).success) return { erro: "Responsável inválido." };
  const { error } = await supabase.from("os_tarefas").update({ mecanico_id: mecanicoId }).eq("id", tarefaId);
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar();
  return {};
}

export async function excluirTarefa(tarefaId: string): Promise<Resultado> {
  const { supabase } = await exigirEditor();
  const { data } = await supabase.from("os_tarefas").select("orcamento_item_id, segundos_trabalhados").eq("id", tarefaId).maybeSingle();
  if (!data) return { erro: "Tarefa não encontrada." };
  if (data.orcamento_item_id) return { erro: "Tarefas do orçamento aprovado não podem ser excluídas." };
  if (data.segundos_trabalhados > 0) return { erro: "Esta tarefa já tem tempo registrado." };
  const { error } = await supabase.from("os_tarefas").delete().eq("id", tarefaId);
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar();
  return {};
}

// ------------------------------------------------------------------ Status e dados da OS

export async function mudarStatus(atendimentoId: string, status: StatusAtendimento, comentario?: string): Promise<Resultado> {
  const { supabase } = await exigirPerfil();
  if (!uuid.safeParse(atendimentoId).success) return { erro: "Atendimento inválido." };
  const { error } = await supabase.rpc("mudar_status_atendimento", {
    p_id: atendimentoId, p_status: status, p_comentario: comentario?.trim() || null,
  });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar(atendimentoId);
  return {};
}

export async function salvarDadosOS(atendimentoId: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirEditor();
  const valores = lerForm(formData);
  const previsao = valores.previsao_entrega ? localParaIso(valores.previsao_entrega) : null;
  if (valores.previsao_entrega && !previsao) return { erro: "Data de previsão inválida.", valores };
  if ((valores.box ?? "").length > 40) return { erro: "Box com no máximo 40 caracteres.", valores };
  if (valores.mecanico_id && !uuid.safeParse(valores.mecanico_id).success) return { erro: "Responsável inválido.", valores };
  const { error } = await supabase
    .from("atendimentos")
    .update({ mecanico_id: valores.mecanico_id || null, box: valores.box?.trim() || null, previsao_entrega: previsao })
    .eq("id", atendimentoId);
  if (error) return { erro: mensagemErroBanco(error), valores };
  await revalidar(atendimentoId);
  return { sucesso: "Dados da OS salvos." };
}

// ------------------------------------------------------------------ Linha do tempo

export async function adicionarComentario(atendimentoId: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  const valores = lerForm(formData);
  const texto = (valores.texto ?? "").trim();
  if (!texto) return { erro: "Escreva o comentário.", valores };
  if (texto.length > 2000) return { erro: "Comentário muito longo.", valores };
  const { error } = await supabase.from("eventos_atendimento").insert({
    oficina_id: perfil.oficina_id, atendimento_id: atendimentoId, tipo: "comentario", texto, publico: valores.publico === "on",
  });
  if (error) return { erro: mensagemErroBanco(error), valores };
  await revalidar(atendimentoId);
  return { sucesso: "Comentário registrado." };
}

/** Anotação rápida do mecânico (interna, não aparece para o cliente). */
export async function anotarRapido(atendimentoId: string, texto: string): Promise<Resultado> {
  const { supabase, perfil } = await exigirPerfil();
  const t = texto.trim();
  if (!t) return { erro: "Escreva a anotação." };
  if (t.length > 2000) return { erro: "Anotação muito longa." };
  const { error } = await supabase.from("eventos_atendimento").insert({
    oficina_id: perfil.oficina_id, atendimento_id: atendimentoId, tipo: "comentario", texto: t, publico: false,
  });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar(atendimentoId);
  return {};
}

export async function registrarFotoServico(
  atendimentoId: string, path: string, legenda: string, publico: boolean,
): Promise<Resultado> {
  const { supabase, perfil } = await exigirPerfil();
  if (!path.startsWith(`${perfil.oficina_id}/servico/${atendimentoId}/`)) return { erro: "Caminho de arquivo inválido." };
  const { error } = await supabase.from("eventos_atendimento").insert({
    oficina_id: perfil.oficina_id, atendimento_id: atendimentoId, tipo: "foto",
    foto_path: path, texto: legenda.trim().slice(0, 2000) || null, publico,
  });
  if (error) {
    await supabase.storage.from("checklists").remove([path]);
    return { erro: mensagemErroBanco(error) };
  }
  await revalidar(atendimentoId);
  return {};
}

export async function alternarVisibilidade(eventoId: string, publico: boolean): Promise<Resultado> {
  const { supabase } = await exigirPerfil();
  const { data, error } = await supabase.from("eventos_atendimento").update({ publico }).eq("id", eventoId).select("atendimento_id");
  if (error) return { erro: mensagemErroBanco(error) };
  if (!data?.length) return { erro: "Você só pode alterar os seus registros." };
  await revalidar(data[0].atendimento_id);
  return {};
}

export async function excluirEvento(eventoId: string): Promise<Resultado> {
  const { supabase } = await exigirPerfil();
  const { data, error } = await supabase.from("eventos_atendimento").delete().eq("id", eventoId).select("atendimento_id, foto_path");
  if (error) return { erro: mensagemErroBanco(error) };
  if (!data?.length) return { erro: "Você só pode excluir os seus registros." };
  if (data[0].foto_path) await supabase.storage.from("checklists").remove([data[0].foto_path]);
  await revalidar(data[0].atendimento_id);
  return {};
}

// ------------------------------------------------------------------ Pagamento e entrega

const esquemaPagamento = z.object({
  forma: z.enum(["dinheiro", "pix", "debito", "credito", "boleto", "outro"], "Escolha a forma de pagamento"),
  valor: z.string().trim()
    .transform((v) => Number(v.replace(/\./g, "").replace(",", ".")))
    .pipe(z.number("Valor inválido").positive("Informe um valor maior que zero").max(9_999_999)),
  parcelas: z.coerce.number().int().min(1).max(24).default(1),
  observacao: z.string().trim().max(300).optional(),
});

export async function registrarPagamento(atendimentoId: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirEditor();
  const valores = lerForm(formData);
  const r = esquemaPagamento.safeParse(valores);
  if (!r.success) return { erro: r.error.issues[0].message, valores };
  const { error } = await supabase.from("pagamentos").insert({
    oficina_id: perfil.oficina_id,
    atendimento_id: atendimentoId,
    forma: r.data.forma,
    valor: Math.round(r.data.valor * 100) / 100,
    parcelas: r.data.forma === "credito" ? r.data.parcelas : 1,
    observacao: r.data.observacao || null,
  });
  if (error) return { erro: mensagemErroBanco(error), valores };
  await revalidar(atendimentoId);
  return { sucesso: "Pagamento registrado." };
}

export async function excluirPagamento(pagamentoId: string): Promise<Resultado> {
  const { supabase, perfil } = await exigirEditor();
  if (!permissoesDe(perfil).excluir) return { erro: "Você não tem permissão para excluir lançamentos. Peça ao administrador." };
  const { data, error } = await supabase.from("pagamentos").delete().eq("id", pagamentoId).select("atendimento_id");
  if (error) return { erro: mensagemErroBanco(error) };
  if (data?.[0]) await revalidar(data[0].atendimento_id);
  return {};
}

export async function registrarEntrega(atendimentoId: string, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirEditor();
  const valores = lerForm(formData);
  const tipo = valores.retirada_tipo === "representante" ? "representante" : "cliente";
  const documento = (valores.documento ?? "").trim();
  if (documento.length > 40) return { erro: "Documento inválido.", valores };
  const { error } = await supabase.rpc("registrar_entrega", {
    p_id: atendimentoId, p_retirado_por: (valores.retirado_por ?? "").trim() || null,
    p_tipo: tipo, p_documento: documento || null,
  });
  if (error) return { erro: mensagemErroBanco(error), valores };
  await revalidar(atendimentoId);
  revalidatePath("/financeiro");
  return { sucesso: "Entrega registrada." };
}

export type TipoExcecao = "pronto_sem_revisao" | "entrega_com_pendencia" | "credito_autorizado";

/** Exceção autorizada pelo administrador, com justificativa (fica na linha do tempo). */
export async function registrarExcecao(atendimentoId: string, tipo: TipoExcecao, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") return { erro: "Só o administrador autoriza exceções." };
  if (!uuid.safeParse(atendimentoId).success) return { erro: "Atendimento inválido." };
  if (!["pronto_sem_revisao", "entrega_com_pendencia", "credito_autorizado"].includes(tipo)) return { erro: "Exceção inválida." };
  const valores = lerForm(formData);
  const justificativa = (valores.justificativa ?? "").trim();
  if (justificativa.length < 10) return { erro: "Escreva o motivo (mínimo de 10 caracteres).", valores };
  if (justificativa.length > 500) return { erro: "Motivo muito longo (máximo de 500 caracteres).", valores };
  const { error } = await supabase.rpc("registrar_excecao", { p_atendimento: atendimentoId, p_tipo: tipo, p_justificativa: justificativa });
  if (error) return { erro: mensagemErroBanco(error), valores };
  await revalidar(atendimentoId);
  revalidatePath("/financeiro");
  return { sucesso: "Exceção registrada." };
}

/** Cria o check-list de saída a partir do de entrada (mesmos itens, sem marcações). */
export async function iniciarChecklistSaida(atendimentoId: string): Promise<Resultado> {
  const { supabase, perfil } = await exigirEditor();
  const { data: entrada } = await supabase
    .from("checklists")
    .select("modelo_nome, itens, km, pertences")
    .eq("atendimento_id", atendimentoId)
    .eq("tipo", "entrada")
    .maybeSingle();
  let itens: ItemChecklist[] = (entrada?.itens as ItemChecklist[] | undefined)?.map((i) => ({
    categoria: i.categoria, item: i.item, situacao: null, ...(i.medida ? { medida: i.medida, valor: null } : {}),
  })) ?? [];
  if (!itens.length) {
    const { data: modelo } = await supabase.from("checklist_modelos").select("id, nome, itens, padrao").eq("padrao", true).maybeSingle();
    if (modelo) itens = itensDoModelo(modelo as ModeloChecklist);
  }
  const { error } = await supabase.from("checklists").insert({
    oficina_id: perfil.oficina_id,
    atendimento_id: atendimentoId,
    tipo: "saida",
    modelo_nome: entrada?.modelo_nome ?? null,
    km: entrada?.km ?? null,
    itens,
    // Pertences deixados na entrada, para conferir na devolução.
    pertences: ((entrada?.pertences as Pertence[] | undefined) ?? []).map((p) => ({ id: p.id, descricao: p.descricao, devolvido: null })),
  });
  if (error && error.code !== "23505") return { erro: mensagemErroBanco(error) };
  redirect(`/atendimentos/${atendimentoId}/checklist?tipo=saida`);
}

export async function excluirChecklistSaida(atendimentoId: string): Promise<Resultado> {
  const { supabase } = await exigirEditor();
  const { data: ck } = await supabase.from("checklists").select("id").eq("atendimento_id", atendimentoId).eq("tipo", "saida").maybeSingle();
  if (!ck) return {};
  const { data: fotos } = await supabase.from("checklist_fotos").select("path").eq("checklist_id", ck.id);
  const { error } = await supabase.from("checklists").delete().eq("id", ck.id);
  if (error) return { erro: mensagemErroBanco(error) };
  if (fotos?.length) await supabase.storage.from("checklists").remove(fotos.map((f) => f.path));
  await revalidar(atendimentoId);
  return {};
}

// ------------------------------------------------------------------ Avisos ao cliente

export async function marcarAviso(avisoId: string, situacao: "enviada" | "descartada"): Promise<Resultado> {
  const { supabase } = await exigirEditor();
  if (!uuid.safeParse(avisoId).success || !["enviada", "descartada"].includes(situacao)) return { erro: "Aviso inválido." };
  const { error } = await supabase.rpc("atualizar_notificacao", { p_id: avisoId, p_situacao: situacao });
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath("/", "layout");
  return {};
}

// ------------------------------------------------------------------ Serviço adicional (autorização)

export type DadosAchado = {
  descricao: string; tipo: "servico" | "peca"; prioridade: "urgente" | "recomendado" | "pode_esperar";
  justificativa: string; grupo: string; subgrupo: string; servicoId: string; quantidade: number; fotoPath: string | null;
};

/**
 * Achado do diagnóstico ou serviço adicional (mecânico ou balcão). Vira pendência de orçamento,
 * nunca execução direta. A justificativa é obrigatória, exceto em "pode esperar".
 */
export async function registrarAchado(atendimentoId: string, dados: DadosAchado): Promise<{ erro?: string; sucesso?: string }> {
  const { supabase } = await exigirPerfil();
  if (!uuid.safeParse(atendimentoId).success) return { erro: "Atendimento inválido." };
  const r = z.object({
    descricao: z.string().trim().max(300, "Descrição muito longa"),
    tipo: z.enum(["servico", "peca"]),
    prioridade: z.enum(["urgente", "recomendado", "pode_esperar"]),
    justificativa: z.string().trim().max(500, "Motivo muito longo"),
    grupo: z.string().trim().max(60),
    subgrupo: z.string().trim().max(60),
    servicoId: z.union([z.uuid(), z.literal("")]),
    quantidade: z.number().finite().gt(0, "Quantidade inválida").max(9999),
    fotoPath: z.string().max(300).nullable(),
  }).safeParse(dados);
  if (!r.success) return { erro: r.error.issues[0].message };
  const d = r.data;
  if (!d.descricao && !d.servicoId) return { erro: "Escolha o serviço do catálogo ou descreva o que precisa ser feito." };
  if (d.prioridade !== "pode_esperar" && d.justificativa.length < 3) return { erro: "Explique por que precisa (o cliente vê essa justificativa)." };
  const { error } = await supabase.rpc("sugerir_servico_adicional", {
    p_atendimento: atendimentoId,
    p_descricao: d.descricao,
    p_tipo: d.tipo,
    p_prioridade: d.prioridade,
    p_justificativa: d.justificativa || null,
    p_grupo: d.grupo || null,
    p_subgrupo: d.subgrupo || null,
    p_servico: d.servicoId || null,
    p_quantidade: d.quantidade,
    p_foto: d.fotoPath,
  });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar(atendimentoId);
  return { sucesso: "Enviado ao balcão para orçar. Só execute depois da autorização do cliente." };
}

/** "Enviar para orçamento": todos os achados pendentes vão para o rascunho, e o editor abre. */
export async function incluirTodasSugestoes(atendimentoId: string): Promise<Resultado> {
  const { supabase } = await exigirEditor();
  if (!uuid.safeParse(atendimentoId).success) return { erro: "Atendimento inválido." };
  const { data, error } = await supabase.rpc("incluir_sugestoes_pendentes", { p_atendimento: atendimentoId });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar(atendimentoId);
  redirect(`/atendimentos/${atendimentoId}/orcamento/${data as string}`);
}

/** Balcão leva a sugestão para o orçamento (rascunho atual ou novo) e abre o editor para precificar. */
export async function incluirSugestao(atendimentoId: string, sugestaoId: string): Promise<Resultado> {
  const { supabase } = await exigirEditor();
  if (!uuid.safeParse(sugestaoId).success || !uuid.safeParse(atendimentoId).success) return { erro: "Sugestão inválida." };
  const { data, error } = await supabase.rpc("incluir_sugestao_orcamento", { p_sugestao: sugestaoId });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar(atendimentoId);
  redirect(`/atendimentos/${atendimentoId}/orcamento/${data as string}`);
}

export async function descartarSugestao(atendimentoId: string, sugestaoId: string, motivo: string): Promise<Resultado> {
  const { supabase } = await exigirEditor();
  if (!uuid.safeParse(sugestaoId).success) return { erro: "Sugestão inválida." };
  const texto = motivo.trim().slice(0, 300);
  const { error } = await supabase.rpc("descartar_sugestao", { p_sugestao: sugestaoId, p_motivo: texto || null });
  if (error) return { erro: mensagemErroBanco(error) };
  await revalidar(atendimentoId);
  return {};
}
