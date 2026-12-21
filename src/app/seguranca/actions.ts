"use server";

import { redirect } from "next/navigation";
import { createClient as clienteSemCookies } from "@supabase/supabase-js";
import { obterSessao } from "@/lib/sessao";
import { problemaNaSenha } from "@/lib/senha";
import { registrarAlerta } from "@/lib/alertas";

export type EstadoSenha = { erro?: string; campos?: Record<string, string>; sucesso?: string };

/** Troca de senha: confere a senha atual (sem mexer na sessão) e aplica as regras de senha forte. */
export async function trocarSenha(_: EstadoSenha, formData: FormData): Promise<EstadoSenha> {
  const { supabase, email, metadados } = await obterSessao();
  const { data: demo } = await supabase.rpc("eh_demo");
  if (demo) return { erro: "Na demonstração a senha não pode ser trocada." };

  const atual = String(formData.get("atual") ?? "");
  const nova = String(formData.get("nova") ?? "");
  const repetir = String(formData.get("repetir") ?? "");
  const fraca = problemaNaSenha(nova, { email, nome: metadados.nome });
  if (fraca) return { campos: { nova: fraca } };
  if (nova !== repetir) return { campos: { repetir: "As duas senhas não são iguais." } };
  if (nova === atual) return { campos: { nova: "A nova senha precisa ser diferente da atual." } };

  // Confere a senha atual num cliente à parte, sem cookies (a sessão da pessoa continua a mesma).
  const conferir = clienteSemCookies(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: erroAtual } = await conferir.auth.signInWithPassword({ email, password: atual });
  if (erroAtual) return { campos: { atual: "Senha atual incorreta." } };
  await conferir.auth.signOut({ scope: "local" });

  const { error } = await supabase.auth.updateUser({ password: nova });
  if (error) {
    if (/pwned|leaked|compromised/i.test(error.message)) return { campos: { nova: "Essa senha apareceu em vazamentos de dados na internet. Escolha outra." } };
    if (/aal2|assurance/i.test(error.message)) return { erro: "Digite o código do aplicativo autenticador antes de trocar a senha." };
    return { erro: "Não foi possível trocar a senha agora. Tente de novo." };
  }
  return { sucesso: "Senha trocada. Use a nova senha no próximo login." };
}

/** Encerra a sessão em todos os aparelhos (celular perdido, senha que pode ter vazado). */
export async function sairDeTodos(): Promise<void> {
  const { supabase, email } = await obterSessao();
  await supabase.auth.signOut({ scope: "global" });
  await registrarAlerta({
    tipo: "seguranca", chave: `sair-todos:${Date.now()}`, titulo: "Uma conta saiu de todos os aparelhos",
    detalhe: `Alguém usou "Sair de todos os aparelhos" na conta ${email.replace(/^(.).*(@.*)$/, "$1***$2")}. Normal quando a pessoa perde o celular ou desconfia da senha.`,
  });
  redirect("/entrar");
}
