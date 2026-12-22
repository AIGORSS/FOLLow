import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisarPlataforma } from "@/lib/alertas";

/**
 * Senhas erradas: o banco guarda só resumos (hash) do e-mail e do IP, por 1 dia.
 * 5 erros do mesmo e-mail no mesmo lugar em 15 minutos pausam novas tentativas dali;
 * muitos erros na mesma conta (de vários lugares) ou no site todo viram alerta para a plataforma.
 */
const resumo = (prefixo: string, valor: string) => createHash("sha256").update(`autosyn:${prefixo}:${valor}`).digest("hex");

export async function chavesDoLogin(email: string) {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "desconhecido";
  return { email: resumo("email", email.trim().toLowerCase()), ip: resumo("ip", ip) };
}

function clienteAdmin() {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}

export async function loginPausado(chaves: { email: string; ip: string }): Promise<boolean> {
  const admin = clienteAdmin();
  if (!admin) return false;
  const { data } = await admin.rpc("login_pausado", { p_email_hash: chaves.email, p_ip_hash: chaves.ip });
  return data === true;
}

export async function registrarFalhaLogin(chaves: { email: string; ip: string }): Promise<void> {
  const admin = clienteAdmin();
  if (!admin) return;
  const { data } = await admin.rpc("registrar_falha_login", { p_email_hash: chaves.email, p_ip_hash: chaves.ip });
  if (data === true) {
    await avisarPlataforma("Muitas senhas erradas", "Houve muitas tentativas de login com senha errada na última hora (numa mesma conta ou no site todo). Pode ser alguém tentando adivinhar senhas.");
  }
}

export async function limparFalhasLogin(chaves: { email: string; ip: string }): Promise<void> {
  const admin = clienteAdmin();
  if (!admin) return;
  await admin.rpc("limpar_falhas_login", { p_email_hash: chaves.email, p_ip_hash: chaves.ip });
}
