"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { esquemaVeiculo, errosDoZod, lerForm } from "@/lib/esquemas";
import { exigirPerfil, mensagemErroBanco, podeEditarCadastros } from "@/lib/sessao";
import type { EstadoForm } from "@/lib/tipos";
import { normalizarPlaca, validarPlaca } from "@/lib/validacao";
import { dadosDaConsulta, type DadosPlaca, type VeiculoApi } from "@/lib/placa";
import { consultaPlacaConfigurada, consultarPlacaApi, limiteDiario } from "@/lib/placa-servico";
import { hojeBrasilia } from "@/lib/relatorios";
import { z } from "zod";
import { chaveModelo, type FotoWiki } from "@/lib/veiculo-modelo";

const ERROS = { duplicado: "Já existe um veículo com esta placa na oficina." };

export async function salvarVeiculo(id: string | null, _: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };

  const valores = lerForm(formData);
  const r = esquemaVeiculo.safeParse(valores);
  if (!r.success) return errosDoZod(r.error, valores);

  if (id) {
    const { error } = await supabase.from("veiculos").update(r.data).eq("id", id);
    if (error) return { erro: mensagemErroBanco(error, ERROS), valores };
    revalidatePath("/veiculos", "layout");
    revalidatePath(`/clientes/${r.data.cliente_id}`);
    return { sucesso: "Veículo atualizado.", valores };
  }

  const { data, error } = await supabase
    .from("veiculos")
    .insert({ ...r.data, oficina_id: perfil.oficina_id })
    .select("id")
    .single();
  if (error) return { erro: mensagemErroBanco(error, ERROS), valores };
  revalidatePath("/veiculos");
  revalidatePath(`/clientes/${r.data.cliente_id}`);
  redirect(`/veiculos/${data.id}`);
}

export type ResultadoPlaca = { dados?: DadosPlaca; aviso?: string; erro?: string };

/** Busca marca, modelo, ano e cor pela placa: primeiro no histórico da oficina, depois no serviço pago. */
export async function buscarDadosPlaca(placaDigitada: string): Promise<ResultadoPlaca> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };
  if (!consultaPlacaConfigurada()) return { erro: "A consulta automática de placa não está configurada." };
  // Consulta paga: fora da demonstração do site.
  if (perfil.oficinas?.demo) return { erro: "Na demonstração a consulta de placa fica desligada. Preencha os dados à mão." };
  const placa = normalizarPlaca(placaDigitada ?? "");
  if (!validarPlaca(placa)) return { erro: "Digite uma placa válida (ABC1234 ou ABC1D23)." };

  const montar = (encontrado: boolean, dados: VeiculoApi | null): ResultadoPlaca => {
    if (!encontrado || !dados) return { erro: "Placa não encontrada na base. Preencha os dados à mão." };
    const d = dadosDaConsulta(dados);
    return { dados: d, aviso: d.roubo ? "Atenção: esta placa tem registro de roubo ou furto." : undefined };
  };

  const { data: salvo } = await supabase
    .from("consultas_placa").select("encontrado, dados, created_at").eq("placa", placa).maybeSingle();
  const recente = salvo && (salvo.encontrado || Date.now() - new Date(salvo.created_at).getTime() < 30 * 86400_000);
  if (recente) return montar(salvo.encontrado, salvo.dados as VeiculoApi | null);

  const inicioDia = new Date(`${hojeBrasilia()}T03:00:00Z`).toISOString();
  const { count } = await supabase
    .from("consultas_placa").select("*", { count: "exact", head: true }).gte("created_at", inicioDia);
  if ((count ?? 0) >= limiteDiario()) {
    return { erro: `Limite de ${limiteDiario()} consultas de placa por dia atingido. Preencha os dados à mão.` };
  }

  const r = await consultarPlacaApi(placa);
  if (r.tipo === "erro") return { erro: r.mensagem };
  const encontrado = r.tipo === "encontrado";
  const dados = encontrado ? r.veiculo : null;
  const { error } = await supabase.from("consultas_placa").upsert(
    { oficina_id: perfil.oficina_id, placa, encontrado, dados, created_at: new Date().toISOString() },
    { onConflict: "oficina_id,placa" },
  );
  if (error) console.error("falha ao guardar consulta de placa", error.message);
  return montar(encontrado, dados);
}

export async function excluirVeiculo(id: string, _: EstadoForm): Promise<EstadoForm> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Você não tem permissão para esta ação." };
  const { error, count } = await supabase.from("veiculos").delete({ count: "exact" }).eq("id", id);
  if (error) return { erro: mensagemErroBanco(error) };
  if (!count) return { erro: "Veículo não encontrado." };
  revalidatePath("/veiculos");
  redirect("/veiculos");
}

/** Guarda a foto do modelo achada na Wikipédia pelo navegador (ou que não há foto livre). */
export async function salvarFotoModelo(marca: string, modelo: string, foto: FotoWiki | null): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Sem permissão." };
  const chave = chaveModelo(marca, modelo);
  if (!chave || marca.length > 60 || modelo.length > 60) return { erro: "Modelo inválido." };
  const r = z.object({
    url: z.string().max(600).startsWith("https://upload.wikimedia.org/"),
    pagina: z.string().max(600).startsWith("https://commons.wikimedia.org/"),
    credito: z.string().max(200).nullable(),
    licenca: z.string().max(60).nullable(),
    artigo: z.string().max(200),
  }).nullable().safeParse(foto);
  if (!r.success) return { erro: "Foto inválida." };
  const { error } = await supabase.rpc("salvar_foto_modelo", {
    p_chave: chave, p_marca: marca, p_modelo: modelo,
    p_imagem_url: r.data?.url ?? null, p_pagina: r.data?.pagina ?? null,
    p_credito: r.data?.credito ?? null, p_licenca: r.data?.licenca ?? null, p_artigo: r.data?.artigo ?? null,
  });
  if (error) return { erro: mensagemErroBanco(error) };
  return {};
}

/** A Wikipédia recusou a busca da foto (limite de acesso ou fora do ar): tenta de novo só daqui a 3 dias. */
export async function adiarFotoModelo(marca: string, modelo: string): Promise<{ erro?: string }> {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) return { erro: "Sem permissão." };
  const chave = chaveModelo(marca, modelo);
  if (!chave || marca.length > 60 || modelo.length > 60) return { erro: "Modelo inválido." };
  const { error } = await supabase.rpc("adiar_foto_modelo", { p_chave: chave, p_marca: marca, p_modelo: modelo });
  if (error) return { erro: mensagemErroBanco(error) };
  return {};
}
