"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { esquemaDadosChecklist, itensDoModelo, posicoesFaltando, type DadosChecklist } from "@/lib/checklist";
import { esquemaCliente, esquemaVeiculo, lerForm } from "@/lib/esquemas";
import { formatarPlaca, normalizarPlaca, validarPlaca } from "@/lib/validacao";
import { STATUS_ENCERRADOS, TIPOS_VEICULO, type TipoVeiculo } from "@/lib/tipos";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import { origemAtual } from "@/lib/origem";
import type { EstadoForm, ModeloChecklist } from "@/lib/tipos";

const BUCKET = "checklists";
const VALIDADE_LINK_SEG = 60 * 60 * 24 * 30; // 30 dias

async function exigirEditor() {
  const sessao = await exigirPerfil();
  if (!podeEditarCadastros(sessao.perfil.papel)) throw new Error("Você não tem permissão para esta ação.");
  return sessao;
}

export type VeiculoEncontrado = {
  id: string; placa: string; descricao: string; cliente: string; telefone: string | null; tipo: TipoVeiculo | null;
  aberto: { id: string; numero: number } | null;
};

/** Procura o carro pela placa para abrir o atendimento sem precisar escolher numa lista. */
export async function procurarPlaca(placaDigitada: string): Promise<{ veiculo?: VeiculoEncontrado; erro?: string }> {
  const { supabase } = await exigirEditor();
  const placa = normalizarPlaca(placaDigitada ?? "");
  if (!validarPlaca(placa)) return { erro: "Digite uma placa válida (ABC1234 ou ABC1D23)." };
  const { data } = await supabase
    .from("veiculos")
    .select("id, placa, marca, modelo, ano, cor, tipo, clientes(nome, telefone), atendimentos(id, numero, status)")
    .eq("placa", placa)
    .maybeSingle();
  if (!data) return {};
  const cliente = data.clientes as unknown as { nome: string; telefone: string | null } | null;
  const atds = (data.atendimentos ?? []) as { id: string; numero: number; status: string }[];
  const aberto = atds.find((a) => !STATUS_ENCERRADOS.includes(a.status as never)) ?? null;
  return {
    veiculo: {
      id: data.id, placa: formatarPlaca(data.placa),
      descricao: [data.marca, data.modelo, data.ano, data.cor].filter(Boolean).join(" · "),
      cliente: cliente?.nome ?? "", telefone: cliente?.telefone ?? null, tipo: (data.tipo as TipoVeiculo | null) ?? null,
      aberto: aberto ? { id: aberto.id, numero: aberto.numero } : null,
    },
  };
}

/**
 * Cadastra (se preciso) cliente e veículo na própria tela de novo atendimento.
 * Devolve o id do veículo ou os erros por campo.
 */
async function veiculoDoFormulario(
  supabase: Awaited<ReturnType<typeof exigirPerfil>>["supabase"],
  oficinaId: string,
  valores: Record<string, string>,
): Promise<{ id?: string; estado?: EstadoForm }> {
  if (valores.veiculo_id) return { id: valores.veiculo_id };
  if (!valores.placa) return { estado: { erro: "Digite a placa do veículo.", campos: { placa: "Digite a placa" }, valores } };

  let clienteId = valores.cliente_id || "";
  let clienteCriado: string | null = null;
  if (!clienteId) {
    const rc = esquemaCliente.safeParse({ tipo_pessoa: "PF", nome: valores.cliente_nome, telefone: valores.cliente_telefone });
    if (!rc.success) {
      const campos: Record<string, string> = {};
      for (const i of rc.error.issues) {
        const k = i.path[0] === "nome" ? "cliente_nome" : i.path[0] === "telefone" ? "cliente_telefone" : String(i.path[0]);
        campos[k] ??= i.message;
      }
      return { estado: { erro: "Corrija os campos destacados.", campos, valores } };
    }
    const { data, error } = await supabase.from("clientes").insert({ ...rc.data, oficina_id: oficinaId }).select("id").single();
    if (error) return { estado: { erro: mensagemErroBanco(error), valores } };
    clienteId = clienteCriado = data.id;
  }

  const rv = esquemaVeiculo.safeParse({
    cliente_id: clienteId, placa: valores.placa, marca: valores.marca, modelo: valores.modelo, ano: valores.ano, cor: valores.cor,
    motorizacao: valores.motorizacao, versao: valores.versao, combustivel: valores.combustivel,
  });
  const tipo = lerTipoVeiculo(valores.tipo_veiculo);
  const desfazer = async () => { if (clienteCriado) await supabase.from("clientes").delete().eq("id", clienteCriado); };
  if (!rv.success) {
    await desfazer();
    const campos: Record<string, string> = {};
    for (const i of rv.error.issues) campos[String(i.path[0])] ??= i.message;
    return { estado: { erro: "Corrija os campos destacados.", campos, valores } };
  }
  const { data: veiculo, error } = await supabase.from("veiculos").insert({ ...rv.data, tipo, oficina_id: oficinaId }).select("id").single();
  if (error) {
    await desfazer();
    return { estado: { erro: mensagemErroBanco(error, { duplicado: "Já existe um veículo com esta placa. Busque a placa de novo." }), valores } };
  }
  revalidatePath("/veiculos");
  revalidatePath("/clientes");
  return { id: veiculo.id };
}

export async function criarAtendimento(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirEditor();
  const valores = lerForm(formData);
  const r = z
    .object({
      modelo_id: z.uuid("Selecione o modelo de check-list"),
      relato_cliente: z.string().trim().max(2000).optional(),
    })
    .safeParse(valores);
  if (!r.success) {
    const campos: Record<string, string> = {};
    r.error.issues.forEach((i) => { campos[String(i.path[0])] ??= i.message; });
    return { erro: "Corrija os campos destacados.", campos, valores };
  }
  if (valores.veiculo_id && !z.uuid().safeParse(valores.veiculo_id).success) return { erro: "Veículo inválido.", valores };
  if (valores.cliente_id && !z.uuid().safeParse(valores.cliente_id).success) return { erro: "Cliente inválido.", valores };

  const resolvido = await veiculoDoFormulario(supabase, perfil.oficina_id, valores);
  if (resolvido.estado) return resolvido.estado;

  const [{ data: veiculo }, { data: modelo }] = await Promise.all([
    supabase.from("veiculos").select("id, cliente_id, km_atual, tipo").eq("id", resolvido.id!).maybeSingle(),
    supabase.from("checklist_modelos").select("id, nome, itens").eq("id", r.data.modelo_id).maybeSingle(),
  ]);
  if (!veiculo) return { erro: "Veículo não encontrado.", valores };
  if (!modelo) return { erro: "Modelo de check-list não encontrado.", valores };
  // Carro já cadastrado: guarda o tipo escolhido no balcão (moto, utilitário…).
  const tipo = lerTipoVeiculo(valores.tipo_veiculo);
  if (tipo && tipo !== veiculo.tipo) await supabase.from("veiculos").update({ tipo }).eq("id", veiculo.id);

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

  // Chegada de um carro agendado: liga o agendamento ao atendimento.
  if (valores.agendamento_id && z.uuid().safeParse(valores.agendamento_id).success) {
    await supabase
      .from("agendamentos")
      .update({ status: "chegou", atendimento_id: atendimento.id, cliente_id: veiculo.cliente_id, veiculo_id: veiculo.id })
      .eq("id", valores.agendamento_id);
    revalidatePath("/agenda");
  }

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

const esquemaReferencia = z.string().regex(/^(slot|avaria|item|pertence|video):[a-z0-9_]{1,40}$/).nullable();

export async function registrarFoto(
  checklistId: string, path: string, referencia: string | null = null,
): Promise<{ erro?: string; id?: string; url?: string }> {
  const { supabase, perfil } = await exigirEditor();
  if (!path.startsWith(`${perfil.oficina_id}/${checklistId}/`)) return { erro: "Caminho de arquivo inválido." };
  if (!esquemaReferencia.safeParse(referencia).success) return { erro: "Vínculo da foto inválido." };
  const { data, error } = await supabase
    .from("checklist_fotos")
    .insert({ oficina_id: perfil.oficina_id, checklist_id: checklistId, path, referencia })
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
    supabase.from("checklists").select("assinatura_path, assinatura_dados").eq("id", checklistId).single(),
    supabase.from("checklist_fotos").select("path, legenda, referencia").eq("checklist_id", checklistId).order("created_at"),
  ]);
  const caminhos = [...(fotos ?? []).map((f) => f.path), ...(checklist?.assinatura_path ? [checklist.assinatura_path] : [])];
  const { data: assinadas, error } = caminhos.length
    ? await supabase.storage.from(BUCKET).createSignedUrls(caminhos, VALIDADE_LINK_SEG)
    : { data: [], error: null };
  if (error) return { erro: error.message };

  const urlDe = (p: string) => assinadas?.find((a) => a.path === p)?.signedUrl ?? null;
  const urls = {
    fotos: (fotos ?? []).map((f) => ({ url: urlDe(f.path), legenda: f.legenda, referencia: f.referencia })).filter((f) => f.url),
    assinatura: checklist?.assinatura_path ? urlDe(checklist.assinatura_path) : (checklist?.assinatura_dados ?? null),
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
  oficina?: AssinaturaOficina | null,
): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirEditor();
  const r = esquemaDadosChecklist.safeParse(dados);
  if (!r.success) return { erro: "Dados do check-list inválidos." };
  const ofi = camposAssinaturaOficina(oficina);
  if ("erro" in ofi) return { erro: ofi.erro };
  if (r.data.km == null) return { erro: "Informe a quilometragem antes de finalizar." };
  const nome = assinatura.assinado_por.trim();
  if (nome.length < 2) return { erro: "Informe o nome de quem está assinando." };
  if (!assinatura.assinatura_path.startsWith(`${perfil.oficina_id}/${id}/`)) return { erro: "Assinatura inválida." };

  const { data: atual } = await supabase.from("checklists").select("tipo").eq("id", id).maybeSingle();
  if (!atual) return { erro: "Check-list não encontrado." };
  if (atual.tipo === "entrada") {
    const { data: refs } = await supabase.from("checklist_fotos").select("referencia").eq("checklist_id", id);
    const faltam = posicoesFaltando((refs ?? []).map((f) => f.referencia));
    if (faltam.length) return { erro: `Faltam fotos obrigatórias: ${faltam.map((p) => p.rotulo).join(", ")}.` };
  }

  const { data: checklist, error } = await supabase
    .from("checklists")
    .update({
      ...r.data,
      ...ofi.campos,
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

/**
 * Inclui um item do check-list (marcado como Problema/Atenção) no orçamento em rascunho
 * do atendimento, criando o rascunho se ainda não houver orçamento em aberto.
 */
export async function adicionarAoOrcamento(
  checklistId: string, indice: number,
): Promise<{ erro?: string; orcamentoId?: string }> {
  const { supabase, perfil } = await exigirEditor();
  if (!z.uuid().safeParse(checklistId).success || !Number.isInteger(indice) || indice < 0) return { erro: "Item inválido." };
  const { data: ck } = await supabase
    .from("checklists").select("atendimento_id, itens, finalizado_em").eq("id", checklistId).maybeSingle();
  if (!ck) return { erro: "Check-list não encontrado." };
  const item = (ck.itens as { item: string; categoria: string; obs?: string; situacao: string | null }[])[indice];
  if (!item || !["avaria", "atencao"].includes(item.situacao ?? "")) return { erro: "Marque o item como Problema ou Atenção." };

  const { data: abertos } = await supabase
    .from("orcamentos").select("id, status").eq("atendimento_id", ck.atendimento_id).in("status", ["rascunho", "enviado"]);
  let orcamentoId = abertos?.find((o) => o.status === "rascunho")?.id as string | undefined;
  if (!orcamentoId && abertos?.length) {
    return { erro: "O orçamento já foi enviado ao cliente. Crie uma nova versão para incluir este item." };
  }
  if (!orcamentoId) {
    const { data: novo, error } = await supabase
      .from("orcamentos")
      .insert({ oficina_id: perfil.oficina_id, atendimento_id: ck.atendimento_id, criado_por: perfil.id })
      .select("id").single();
    if (error) return { erro: mensagemErroBanco(error) };
    orcamentoId = novo.id as string;
  }

  const { count } = await supabase.from("orcamento_itens").select("id", { count: "exact", head: true }).eq("orcamento_id", orcamentoId);
  const descricao = [`${item.categoria}: ${item.item}`, item.obs?.trim()].filter(Boolean).join(" — ").slice(0, 200);
  const { error } = await supabase.from("orcamento_itens").insert({
    oficina_id: perfil.oficina_id,
    orcamento_id: orcamentoId,
    ordem: count ?? 0,
    tipo: "servico",
    descricao,
    quantidade: 1,
    preco_unitario: 0,
    prioridade: item.situacao === "avaria" ? "urgente" : "recomendado",
  });
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath(`/atendimentos/${ck.atendimento_id}`);
  return { orcamentoId };
}

/**
 * Gera (ou reaproveita) o link para o cliente revisar e assinar o check-list no próprio celular.
 * Salva os dados atuais e confere o que é obrigatório antes de liberar o link.
 */
export async function gerarLinkAssinatura(
  checklistId: string, dados: DadosChecklist, oficina?: AssinaturaOficina | null,
): Promise<{ erro?: string; url?: string; telefone?: string | null }> {
  const { supabase } = await exigirEditor();
  const r = esquemaDadosChecklist.safeParse(dados);
  if (!r.success) return { erro: "Dados do check-list inválidos." };
  const ofi = camposAssinaturaOficina(oficina);
  if ("erro" in ofi) return { erro: ofi.erro };
  if (r.data.km == null) return { erro: "Informe a quilometragem antes de enviar para assinatura." };

  const { data: ck } = await supabase
    .from("checklists")
    .select("tipo, token_assinatura, finalizado_em, atendimentos(clientes(telefone))")
    .eq("id", checklistId)
    .maybeSingle();
  if (!ck) return { erro: "Check-list não encontrado." };
  if (ck.finalizado_em) return { erro: "Este check-list já foi assinado." };
  if (ck.tipo === "entrada") {
    const { data: refs } = await supabase.from("checklist_fotos").select("referencia").eq("checklist_id", checklistId);
    const faltam = posicoesFaltando((refs ?? []).map((f) => f.referencia));
    if (faltam.length) return { erro: `Faltam fotos obrigatórias: ${faltam.map((p) => p.rotulo).join(", ")}.` };
  }

  const token = (ck.token_assinatura as string | null) ?? crypto.randomUUID();
  const { error } = await supabase.from("checklists").update({ ...r.data, ...ofi.campos, token_assinatura: token, enviado_assinatura_em: new Date().toISOString() }).eq("id", checklistId);
  if (error) return { erro: mensagemErroBanco(error) };
  // Fotos visíveis para o cliente na página de assinatura (30 dias).
  const urls = await renovarUrlsPublicas(supabase, checklistId);
  if (urls.erro) return { erro: `Não foi possível preparar as fotos: ${urls.erro}` };

  const telefone = (ck.atendimentos as unknown as { clientes: { telefone: string | null } | null } | null)?.clientes?.telefone ?? null;
  return { url: `${await origemAtual()}/assinar/${token}`, telefone };
}

/** Troca o link do cliente (enviado à pessoa errada, ou para reabrir um link expirado). */
export async function trocarLinkCliente(atendimentoId: string, _: EstadoForm): Promise<EstadoForm> {
  const { supabase } = await exigirEditor();
  const { error } = await supabase.rpc("revogar_links", { p_atendimento: atendimentoId });
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath(`/atendimentos/${atendimentoId}`);
  return { sucesso: "Link trocado: o anterior não abre mais. Envie o novo link ao cliente." };
}

/** "Manter fotos": reclamação ou garantia em aberto segura as fotos além do prazo de guarda. */
export async function manterFotos(atendimentoId: string, manter: boolean): Promise<{ erro?: string }> {
  const { supabase } = await exigirEditor();
  const { error } = await supabase.from("atendimentos").update({ reter_midia: manter }).eq("id", atendimentoId);
  if (error) return { erro: mensagemErroBanco(error) };
  revalidatePath(`/atendimentos/${atendimentoId}`);
  return {};
}

function lerTipoVeiculo(valor: string | undefined): TipoVeiculo | null {
  return TIPOS_VEICULO.some((t) => t.valor === valor) ? (valor as TipoVeiculo) : null;
}

/** Assinatura de quem fez o check-list pela oficina (opcional): imagem PNG em data URL. */
type AssinaturaOficina = { nome: string; dados: string };

function camposAssinaturaOficina(o: AssinaturaOficina | null | undefined):
  { campos: { assinatura_oficina_nome?: string; assinatura_oficina_dados?: string } } | { erro: string } {
  if (!o) return { campos: {} };
  const nome = (o.nome ?? "").trim();
  if (nome.length < 2 || nome.length > 120) return { erro: "Informe o nome do responsável da oficina." };
  if (typeof o.dados !== "string" || !o.dados.startsWith("data:image/png;base64,") || o.dados.length > 400_000) {
    return { erro: "Assinatura do responsável inválida." };
  }
  return { campos: { assinatura_oficina_nome: nome, assinatura_oficina_dados: o.dados } };
}
