import "server-only";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { origemAtual } from "@/lib/origem";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { assuntoAviso, htmlAviso, mensagemAviso } from "@/lib/notificacoes";
import type { StatusAtendimento } from "@/lib/tipos";

type Cliente = Awaited<ReturnType<typeof createClient>>;

type Reservado = {
  id: string; status: StatusAtendimento; email: string; cliente: string; numero: number;
  veiculo: string; placa: string; oficina: string; oficina_telefone: string | null; token: string;
  garantia_ate: string | null; previsao_entrega: string | null;
};

/** E-mail só funciona com RESEND_API_KEY e EMAIL_REMETENTE configurados no servidor. */
export const emailConfigurado = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_REMETENTE);

export async function enviarResend(para: string, assunto: string, texto: string): Promise<string | null> {
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_REMETENTE, to: [para], subject: assunto, text: texto, html: htmlAviso(texto) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) return null;
    const corpo = await r.text().catch(() => "");
    return `Resend ${r.status}: ${corpo.slice(0, 300)}`;
  } catch (e) {
    return `Falha de rede: ${(e as Error).message}`.slice(0, 300);
  }
}

/** Envia os e-mails pendentes da oficina do usuário logado. */
export async function processarEmails(supabase: Cliente, origem: string) {
  if (!emailConfigurado()) return;
  const { data, error } = await supabase.rpc("reservar_emails", { p_limite: 10 });
  if (error || !data?.length) return;
  for (const n of data as Reservado[]) {
    const dados = {
      status: n.status,
      cliente: n.cliente,
      veiculo: n.veiculo,
      placa: formatarPlaca(n.placa),
      oficina: n.oficina,
      oficinaTelefone: n.oficina_telefone ? formatarTelefone(n.oficina_telefone) : null,
      link: `${origem}/a/${n.token}`,
      previsao: n.previsao_entrega,
      garantiaAte: n.garantia_ate,
    };
    const falha = await enviarResend(n.email, assuntoAviso(dados), mensagemAviso(dados));
    // Sem erro: enviado. Com erro: fica pendente (a reserva expira e tenta de novo, até 3 vezes).
    if (!falha) await supabase.rpc("atualizar_notificacao", { p_id: n.id, p_situacao: "enviada" });
    else console.error("[notificacoes] e-mail não enviado", n.id, falha);
  }
}

/**
 * Agenda o envio dos e-mails pendentes para depois da resposta (não atrasa a tela).
 * É "melhor esforço": o que não sair agora sai na próxima ação ou página aberta pela equipe.
 */
export async function agendarEmails() {
  if (!emailConfigurado()) return;
  const supabase = await createClient();
  const origem = await origemAtual();
  after(() => processarEmails(supabase, origem));
}
