"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { agendarPush } from "@/lib/push";
import { avisarDecisao } from "@/lib/acesso-email";
import { origemAtual } from "@/lib/origem";
import type { EstadoForm } from "@/lib/tipos";
import { lerDecimal } from "@/lib/orcamento";
import { TODOS_MODULOS, dataBR } from "@/lib/licenca";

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
  revalidatePath("/plataforma", "layout");
  agendarPush();

  const r = (data as { oficina_nome: string; responsavel_nome: string | null; responsavel_email: string | null }[])[0];
  const falha = await avisarDecisao(r?.responsavel_email ?? null, {
    oficina: r?.oficina_nome ?? "", nome: r?.responsavel_nome ?? null, liberada: liberar, motivo, origem: await origemAtual(),
  });
  const feito = liberar ? "Oficina liberada." : "Pedido recusado.";
  if (falha) return { sucesso: `${feito} O e-mail para o responsável não saiu (${falha}).` };
  return { sucesso: `${feito} O responsável foi avisado por e-mail.` };
}

const ID = /^[0-9a-f-]{36}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const inteiro = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").replace(/\D/g, "");
  return v ? Number(v) : null;
};
const erroAmigavel = (m: string) => (m === "Sem permissão" ? "Você não administra a plataforma." : m);

function atualizarTelas(oficina?: string) {
  revalidatePath("/plataforma", "layout");
  if (oficina) revalidatePath(`/plataforma/oficinas/${oficina}`);
  agendarPush();
}

/** Plano, validade e período de teste de uma oficina. */
export async function salvarLicenca(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  const plano = texto(f, "plano");
  const ate = texto(f, "ate");
  if (!ID.test(oficina) || !ID.test(plano)) return { erro: "Escolha o plano." };
  if (ate && !DATA.test(ate)) return { erro: "Data de validade inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_salvar_licenca", {
    p_oficina: oficina, p_plano: plano, p_ate: (ate || null) as string, p_em_teste: f.get("em_teste") === "on",
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: "Licença salva." };
}

/** Pagamento recebido: a validade avança. */
export async function registrarPagamento(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  const valor = lerDecimal(texto(f, "valor", 20));
  const meses = inteiro(f, "meses");
  const pagoEm = texto(f, "pago_em");
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  if (valor == null || valor < 0) return { erro: "Informe o valor recebido." };
  if (!meses || meses < 1 || meses > 36) return { erro: "Informe quantos meses o pagamento cobre (1 a 36)." };
  if (pagoEm && !DATA.test(pagoEm)) return { erro: "Data do pagamento inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("plataforma_registrar_pagamento", {
    p_oficina: oficina, p_valor: valor, p_meses: meses, p_pago_em: (pagoEm || null) as string,
    p_forma: texto(f, "forma", 20) || "pix", p_observacao: texto(f, "observacao", 300) || undefined,
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: `Pagamento registrado. Licença válida até ${dataBR(data as string)}.` };
}

export async function excluirPagamento(oficina: string, pagamento: string): Promise<EstadoForm> {
  if (!ID.test(oficina) || !ID.test(pagamento)) return { erro: "Pagamento inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_excluir_pagamento", { p_pagamento: pagamento });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: "Pagamento excluído." };
}

export async function bloquearOficina(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  const bloquear = f.get("acao") === "bloquear";
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_bloquear", {
    p_oficina: oficina, p_bloquear: bloquear, p_motivo: texto(f, "motivo") || undefined,
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: bloquear ? "Oficina bloqueada. A equipe perdeu o acesso agora." : "Oficina desbloqueada." };
}

export async function anotar(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = texto(f, "oficina");
  const nota = texto(f, "nota", 1000);
  if (!ID.test(oficina)) return { erro: "Oficina inválida." };
  if (!nota) return { erro: "Escreva a anotação." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_nota", { p_oficina: oficina, p_texto: nota });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas(oficina);
  return { sucesso: "Anotação salva." };
}

export async function salvarPlano(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const id = texto(f, "id");
  const nome = texto(f, "nome", 60);
  const preco = lerDecimal(texto(f, "preco", 20)) ?? 0;
  if (!nome) return { erro: "Dê um nome ao plano." };
  if (id && !ID.test(id)) return { erro: "Plano inválido." };
  const modulos = f.getAll("modulos").map(String).filter((m) => (TODOS_MODULOS as string[]).includes(m));
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_salvar_plano", {
    p_id: (id || null) as string, p_nome: nome, p_descricao: texto(f, "descricao", 300), p_preco: preco,
    p_max_usuarios: inteiro(f, "max_usuarios") as number, p_max_atendimentos: inteiro(f, "max_atendimentos") as number,
    p_max_armazenamento_mb: (() => { const gb = lerDecimal(texto(f, "max_armazenamento_gb", 10)); return gb ? Math.round(gb * 1024) : null; })() as number,
    p_modulos: modulos, p_ativo: f.get("ativo") === "on", p_padrao: f.get("padrao") === "on",
  });
  if (error) return { erro: error.message.includes("planos_nome_key") ? "Já existe um plano com esse nome." : erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: id ? "Plano salvo." : "Plano criado." };
}

export async function salvarRegras(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const teste = inteiro(f, "dias_teste");
  const carencia = inteiro(f, "dias_carencia");
  const avisar = inteiro(f, "avisar_dias");
  const apos = texto(f, "apos_carencia");
  if (teste == null || teste > 365) return { erro: "Dias de teste: de 0 a 365." };
  if (carencia == null || carencia > 60) return { erro: "Dias de carência: de 0 a 60." };
  if (!avisar || avisar > 60) return { erro: "Avisar com antecedência: de 1 a 60 dias." };
  if (apos !== "somente_leitura" && apos !== "bloqueio") return { erro: "Escolha o que acontece depois da carência." };
  const whats = texto(f, "contato_whatsapp", 30).replace(/\D/g, "");
  if (whats && (whats.length < 10 || whats.length > 13)) return { erro: "WhatsApp com DDD, só números." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("plataforma_salvar_config", {
    p_dias_teste: teste, p_dias_carencia: carencia, p_apos_carencia: apos, p_avisar_dias: avisar,
    p_contato_whatsapp: whats || (null as unknown as string),
  });
  if (error) return { erro: erroAmigavel(error.message) };
  atualizarTelas();
  return { sucesso: "Regras salvas. As licenças foram recalculadas." };
}
