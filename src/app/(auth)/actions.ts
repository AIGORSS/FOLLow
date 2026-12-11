"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lerForm } from "@/lib/esquemas";
import type { EstadoForm } from "@/lib/tipos";

function traduzirErroAuth(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(msg)) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  if (/already registered/i.test(msg)) return "Este e-mail já tem conta. Use a opção Entrar.";
  if (/password/i.test(msg)) return "Senha fraca: use pelo menos 8 caracteres.";
  if (/fetch failed|network/i.test(msg)) return "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.";
  if (/rate limit/i.test(msg)) return "Muitas tentativas. Aguarde alguns minutos.";
  return msg;
}

/** Só caminhos internos (evita mandar a pessoa para outro site depois do login). */
function destinoSeguro(v: string | undefined): string {
  return v && /^\/(?!\/)[\w\-/]*$/.test(v) ? v : "/";
}

export async function entrar(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const valores = lerForm(formData);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: valores.email ?? "",
    password: valores.senha ?? "",
  });
  if (error) return { erro: traduzirErroAuth(error.message), valores: { email: valores.email } };
  redirect(destinoSeguro(valores.proximo));
}

const esquemaCadastro = z.object({
  nome: z.string().trim().min(2, "Informe seu nome"),
  oficina: z.string().trim(),
  email: z.email("E-mail inválido").trim().toLowerCase(),
  senha: z.string().min(8, "Mínimo de 8 caracteres"),
});

export async function cadastrar(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const valores = lerForm(formData);
  const r = esquemaCadastro.safeParse(valores);
  const semSenha = { ...valores, senha: "" };
  if (!r.success) {
    const campos: Record<string, string> = {};
    r.error.issues.forEach((i) => { campos[String(i.path[0])] ??= i.message; });
    return { erro: "Corrija os campos destacados.", campos, valores: semSenha };
  }

  const origem = (await headers()).get("origin") ?? "";
  // Código de quem indicou (link /cadastro?ind=…): vira o vínculo quando a oficina for criada.
  const ind = String(formData.get("indicacao") ?? "").trim().toUpperCase();
  const indicacao = /^[A-Z0-9]{6,12}$/.test(ind) ? ind : undefined;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: r.data.email,
    password: r.data.senha,
    options: {
      emailRedirectTo: `${origem}/auth/confirm`,
      data: { nome: r.data.nome, oficina_nome: r.data.oficina, ...(indicacao ? { indicacao } : {}) },
    },
  });
  if (error) return { erro: traduzirErroAuth(error.message), valores: semSenha };

  // Projeto sem confirmação de e-mail: já há sessão.
  if (data.session) redirect("/bem-vindo");

  return {
    sucesso: `Enviamos um link de confirmação para ${r.data.email}. Abra o e-mail para ativar sua conta.`,
  };
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}
