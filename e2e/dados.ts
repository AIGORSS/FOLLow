import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Contas descartáveis criadas e apagadas pelo próprio teste. */
export const ADMIN = { email: "e2e.admin@follow.test", senha: "E2e-Senha-Forte-123", nome: "Ana Teste" };
export const MECANICO = { email: "e2e.mecanico@follow.test", senha: "E2e-Senha-Forte-123", nome: "Carlos Teste" };
export const OFICINA = "Oficina E2E";

function variavel(nome: string) {
  const v = process.env[nome];
  if (!v) throw new Error(`Defina ${nome} (veja "Testes ponta a ponta" no README).`);
  return v;
}

/** Cliente com a chave de serviço: ignora RLS. Só roda na máquina de quem testa, nunca no navegador. */
export function servico(): SupabaseClient {
  return createClient(variavel("NEXT_PUBLIC_SUPABASE_URL"), variavel("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function idDoUsuario(sb: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u) return u.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

/** Lista recursivamente todos os arquivos de uma pasta do bucket. */
async function listarArquivos(sb: SupabaseClient, pasta: string): Promise<string[]> {
  const { data, error } = await sb.storage.from("checklists").list(pasta, { limit: 1000 });
  if (error) throw error;
  const caminhos: string[] = [];
  for (const item of data ?? []) {
    const caminho = `${pasta}/${item.name}`;
    if (item.id) caminhos.push(caminho);
    else caminhos.push(...(await listarArquivos(sb, caminho)));
  }
  return caminhos;
}

/** Apaga fotos, oficina (em cascata) e as contas de teste. Pode ser chamado mais de uma vez. */
export async function apagarDadosDeTeste() {
  const sb = servico();
  const ids = (await Promise.all([ADMIN, MECANICO].map((u) => idDoUsuario(sb, u.email)))).filter((x): x is string => Boolean(x));
  if (ids.length) {
    const { data: perfis } = await sb.from("perfis").select("oficina_id").in("id", ids);
    for (const oficinaId of new Set((perfis ?? []).map((p) => p.oficina_id as string))) {
      const arquivos = await listarArquivos(sb, oficinaId);
      for (let i = 0; i < arquivos.length; i += 100) {
        const { error } = await sb.storage.from("checklists").remove(arquivos.slice(i, i + 100));
        if (error) throw error;
      }
      const { error } = await sb.from("oficinas").delete().eq("id", oficinaId);
      if (error) throw error;
    }
    for (const id of ids) {
      const { error } = await sb.auth.admin.deleteUser(id);
      if (error) throw error;
    }
  }
}

/** Cria as duas contas, a oficina (pelo fluxo normal) e coloca o mecânico na equipe. */
export async function criarDadosDeTeste() {
  await apagarDadosDeTeste();
  const sb = servico();
  const criados: Record<string, string> = {};
  for (const u of [ADMIN, MECANICO]) {
    const { data, error } = await sb.auth.admin.createUser({
      email: u.email, password: u.senha, email_confirm: true, user_metadata: { nome: u.nome },
    });
    if (error) throw error;
    criados[u.email] = data.user.id;
  }

  // A oficina nasce pela mesma função que o app usa no primeiro acesso.
  const anon = createClient(variavel("NEXT_PUBLIC_SUPABASE_URL"), variavel("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const login = await anon.auth.signInWithPassword({ email: ADMIN.email, password: ADMIN.senha });
  if (login.error) throw login.error;
  const { error: erroOficina } = await anon.rpc("criar_oficina", { p_nome_oficina: OFICINA, p_nome_usuario: ADMIN.nome });
  if (erroOficina) throw erroOficina;
  const { data: perfil } = await anon.from("perfis").select("oficina_id").single();
  await anon.auth.signOut();
  // Oficina nova nasce em análise; o teste libera direto (papel de servidor).
  const { error: erroLiberar } = await sb.from("oficinas").update({ acesso: "liberada" }).eq("id", perfil!.oficina_id);
  if (erroLiberar) throw erroLiberar;

  const { error } = await sb.from("perfis").insert({
    id: criados[MECANICO.email], oficina_id: perfil!.oficina_id, nome: MECANICO.nome, email: MECANICO.email, papel: "mecanico",
  });
  if (error) throw error;
}
