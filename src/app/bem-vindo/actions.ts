"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { agendarPush } from "@/lib/push";
import { avisarPedidoAcesso } from "@/lib/acesso-email";
import { origemAtual } from "@/lib/origem";
import { lerForm } from "@/lib/esquemas";
import type { EstadoForm } from "@/lib/tipos";

export async function criarOficina(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const v = lerForm(formData);
  const oficina = (v.oficina ?? "").trim();
  const nome = (v.nome ?? "").trim();
  const campos: Record<string, string> = {};
  if (oficina.length < 2) campos.oficina = "Informe o nome da oficina";
  if (nome.length < 2) campos.nome = "Informe seu nome";
  const telefone = (v.telefone ?? "").replace(/\D/g, "");
  if (telefone.length < 10 || telefone.length > 13) campos.telefone = "Informe o WhatsApp com DDD";
  const cidade = (v.cidade ?? "").trim();
  if (cidade.length < 2 || cidade.length > 120) campos.cidade = "Informe a cidade";
  const mensagem = (v.mensagem ?? "").trim().slice(0, 500);
  if (Object.keys(campos).length) return { erro: "Corrija os campos destacados.", campos, valores: v };

  const supabase = await createClient();
  const { error } = await supabase.rpc("criar_oficina", {
    p_nome_oficina: oficina, p_nome_usuario: nome, p_telefone: telefone, p_cidade: cidade, p_mensagem: mensagem || undefined,
  });
  if (error) return { erro: error.message, valores: v };
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims.email as string | undefined) ?? "";
  const origem = await origemAtual();
  // O e-mail para a plataforma sai depois da resposta (não atrasa a tela).
  after(() => avisarPedidoAcesso({ oficina, nome, email, telefone, cidade, mensagem, origem }));
  agendarPush();
  redirect("/bem-vindo");
}

export async function aceitarConvite(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const v = lerForm(formData);
  const supabase = await createClient();
  const { error } = await supabase.rpc("aceitar_convite", { p_nome_usuario: (v.nome ?? "").trim() });
  if (error) return { erro: error.message, valores: v };
  redirect("/");
}
