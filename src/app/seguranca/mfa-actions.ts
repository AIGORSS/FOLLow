"use server";

import { createClient } from "@/lib/supabase/server";

/**
 * Verificação em duas etapas pelo servidor: o código vai para o Supabase Auth daqui e a sessão
 * já verificada (aal2) volta nos cookies da resposta.
 */
const CODIGO = /^\d{6}$/;
const FATOR = /^[0-9a-f-]{36}$/i;

export type RespostaMfa = { erro?: string };

function erroCodigo(msg: string): string {
  if (/rate|many|too/i.test(msg)) return "Muitas tentativas. Aguarde um minuto e tente de novo.";
  return "Código incorreto ou vencido. Confira se o horário do celular está automático e digite o código atual.";
}

export async function verificarCodigo(fatorId: string, codigo: string): Promise<RespostaMfa> {
  const limpo = codigo.replace(/\D/g, "");
  if (!FATOR.test(fatorId) || !CODIGO.test(limpo)) return { erro: "Digite os 6 números do aplicativo." };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fatorId, code: limpo });
  return error ? { erro: erroCodigo(error.message) } : {};
}

export async function iniciarCadastro(): Promise<{ erro?: string; id?: string; qr?: string; segredo?: string }> {
  const supabase = await createClient();
  const { data: demo } = await supabase.rpc("eh_demo");
  if (demo) return { erro: "Na demonstração esta opção fica desligada." };
  // Tentativas anteriores que não foram confirmadas atrapalham um novo cadastro.
  const { data: todos } = await supabase.auth.mfa.listFactors();
  for (const f of (todos?.all ?? []).filter((f) => f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp", issuer: "AutoSyn", friendlyName: `AutoSyn ${new Date().toISOString().slice(0, 16)}`,
  });
  if (error || !data) return { erro: "Não foi possível começar agora. Tente de novo em instantes." };
  return { id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret };
}

export async function desativar(fatorId: string): Promise<RespostaMfa> {
  if (!FATOR.test(fatorId)) return { erro: "Fator inválido." };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId: fatorId });
  return error ? { erro: "Não foi possível desativar. Saia, entre de novo com o código e tente outra vez." } : {};
}
