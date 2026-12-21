import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_SUPORTE, type SuporteAtual } from "@/lib/suporte";
import type { Papel, Perfil } from "@/lib/tipos";
import { permissoesDe, type Permissao } from "@/lib/permissoes";

/** Dados da oficina que vêm junto com o perfil (demo = cópia de demonstração do site). */
export type OficinaDoPerfil = { nome: string; demo?: boolean; demo_expira_em?: string | null };

/** Usuário logado + perfil (pode não ter perfil ainda). Memoizado por requisição. */
export const obterSessao = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/entrar");

  const userId = data.claims.sub;
  const aal = (data.claims.aal as string | undefined) ?? "aal1";
  const email = (data.claims.email as string | undefined) ?? "";
  const metadados = (data.claims.user_metadata ?? {}) as Record<string, string>;

  // Modo suporte: o administrador da plataforma vê o app como a oficina (só consulta).
  // O cookie só evita a consulta extra; quem decide é a sessão de suporte no banco.
  let suporte: SuporteAtual | null = null;
  if ((await cookies()).has(COOKIE_SUPORTE)) {
    const { data: s } = await supabase.rpc("suporte_atual");
    suporte = (s as SuporteAtual | null) ?? null;
  }
  if (suporte) {
    const perfil: Perfil & { oficinas: OficinaDoPerfil | null } = {
      id: userId, oficina_id: suporte.oficina_id, nome: "Suporte AutoSyn", email, papel: "admin", ativo: true,
      oficinas: { nome: suporte.oficina_nome },
    } as Perfil & { oficinas: OficinaDoPerfil };
    return { supabase, userId, email, metadados, perfil, suporte, aal };
  }

  const { data: perfil } = await supabase
    .from("perfis")
    .select("id, oficina_id, nome, email, papel, ativo, pode_ver_financeiro, pode_ver_indicadores, pode_editar_precos, pode_excluir_lancamentos, oficinas(nome, demo, demo_expira_em)")
    .eq("id", userId)
    .maybeSingle();

  return {
    supabase,
    userId,
    email,
    metadados,
    perfil: perfil as (Perfil & { oficinas: OficinaDoPerfil | null }) | null,
    suporte,
    aal,
  };
});

/**
 * Quem ativou a verificação em duas etapas e entrou só com a senha vai para a tela do código.
 * Só consulta o banco quando a sessão ainda não passou pela segunda etapa e algo veio vazio.
 */
export async function exigirSegundaEtapa(proximo?: string) {
  const sessao = await obterSessao();
  if (sessao.aal === "aal2") return;
  const { data: pendente } = await sessao.supabase.rpc("mfa_pendente");
  if (pendente === true) redirect(`/verificar${proximo ? `?proximo=${encodeURIComponent(proximo)}` : ""}`);
}

/** Exige usuário com perfil ativo; caso contrário, manda para o onboarding. */
export async function exigirPerfil() {
  const sessao = await obterSessao();
  // Sem oficina visível = oficina ainda em análise (ou recusada): a tela de boas-vindas explica.
  if (!sessao.perfil || !sessao.perfil.ativo || !sessao.perfil.oficinas) {
    await exigirSegundaEtapa();
    redirect("/bem-vindo");
  }
  return { ...sessao, perfil: sessao.perfil };
}

/** Exige a permissão (administrador sempre tem); sem ela, volta para o Painel. */
export async function exigirPermissao(permissao: Permissao) {
  const sessao = await exigirPerfil();
  const permissoes = permissoesDe(sessao.perfil);
  if (!permissoes[permissao]) redirect("/");
  return { ...sessao, permissoes };
}

export const podeEditarCadastros = (papel: Papel) =>
  papel === "admin" || papel === "atendente";

/** Traduz erros comuns do Postgres/PostgREST para mensagens amigáveis. */
export function mensagemErroBanco(
  erro: { code?: string; message: string } | null,
  contexto: Record<string, string> = {},
): string {
  if (!erro) return "Erro desconhecido";
  if (erro.code === "23505") return contexto.duplicado ?? "Registro já cadastrado.";
  if (erro.code === "23503") return contexto.vinculado ?? "Registro possui vínculos e não pode ser removido.";
  if (erro.code === "42501") return "Você não tem permissão para esta ação.";
  if (erro.code === "23514") return "Algum campo está em formato inválido.";
  return erro.message;
}
