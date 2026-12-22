import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigurado, enviarResend } from "@/lib/notificacoes-email";
import { emailsPlataforma } from "@/lib/acesso-email";

export type TipoAlerta = "erro" | "login" | "seguranca";

/** Tira do texto o que pode identificar alguém ou abrir um link (e-mails, tokens, números longos). */
export function semDadosPessoais(texto: string): string {
  return texto
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[e-mail]")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[id]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/\d{6,}/g, "[número]");
}

function clienteAdmin() {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}

/** Avisa os administradores da plataforma por e-mail (se o e-mail estiver configurado). */
export async function avisarPlataforma(titulo: string, detalhe: string): Promise<void> {
  if (!emailConfigurado()) return;
  const admin = clienteAdmin();
  const { data } = admin ? await admin.from("plataforma_admins").select("email") : { data: null };
  const para = [...new Set([...emailsPlataforma(), ...((data ?? []) as { email: string }[]).map((d) => d.email.toLowerCase())])];
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://autosyn.vercel.app";
  const texto = `${titulo}\n\n${detalhe}\n\nVeja os detalhes e marque como resolvido em ${site}/plataforma/seguranca`;
  await Promise.allSettled(para.map((p) => enviarResend(p, `[AutoSyn] ${titulo}`, texto)));
}

/** Registra um alerta para a plataforma (somando repetidos) e avisa por e-mail quando é novo. Nunca lança erro. */
export async function registrarAlerta(a: { tipo: TipoAlerta; chave: string; titulo: string; detalhe: string }): Promise<void> {
  try {
    const admin = clienteAdmin();
    if (!admin) return;
    const detalhe = semDadosPessoais(a.detalhe).slice(0, 2000);
    const { data } = await admin.rpc("registrar_alerta", {
      p_tipo: a.tipo, p_chave: a.chave.slice(0, 200), p_titulo: a.titulo.slice(0, 200), p_detalhe: detalhe,
    });
    if (data === true) await avisarPlataforma(a.titulo, detalhe);
  } catch {
    // Alerta é melhor esforço: nunca derruba a página.
  }
}
