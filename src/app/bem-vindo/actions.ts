"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { lerForm } from "@/lib/esquemas";
import type { EstadoForm } from "@/lib/tipos";

export async function criarOficina(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const v = lerForm(formData);
  const oficina = (v.oficina ?? "").trim();
  const nome = (v.nome ?? "").trim();
  const campos: Record<string, string> = {};
  if (oficina.length < 2) campos.oficina = "Informe o nome da oficina";
  if (nome.length < 2) campos.nome = "Informe seu nome";
  if (Object.keys(campos).length) return { erro: "Corrija os campos destacados.", campos, valores: v };

  const supabase = await createClient();
  const { error } = await supabase.rpc("criar_oficina", { p_nome_oficina: oficina, p_nome_usuario: nome });
  if (error) return { erro: error.message, valores: v };
  redirect("/");
}

export async function aceitarConvite(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const v = lerForm(formData);
  const supabase = await createClient();
  const { error } = await supabase.rpc("aceitar_convite", { p_nome_usuario: (v.nome ?? "").trim() });
  if (error) return { erro: error.message, valores: v };
  redirect("/");
}
