import { autorizadoPorSegredo } from "@/lib/segredo";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigurado, enviarResend } from "@/lib/notificacoes-email";
import { hojeBrasilia } from "@/lib/relatorios";
import { emailRevisao } from "@/lib/pos-venda";
import { formatarTelefone } from "@/lib/validacao";
import { processarPush } from "@/lib/push";

// Chamado todo dia às 8h (Brasília) pelo agendamento "lembretes-revisao" (vercel.json).
// Para as oficinas com o lembrete automático ligado: marca os lembretes do dia, avisa a equipe
// (notificação no celular com a mensagem pronta) e manda o e-mail para clientes com e-mail.
// Precisa de CRON_SECRET e SUPABASE_SECRET_KEY; o e-mail, de RESEND_API_KEY e EMAIL_REMETENTE.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Lembrete = {
  atendimento_id: string; oficina_id: string; oficina: string; oficina_telefone: string | null; agenda_link: string | null;
  cliente: string; email: string | null; placa: string; veiculo: string | null; revisao_em: string; revisao_km: number | null;
};

export async function GET(request: Request) {
  if (!autorizadoPorSegredo(request)) return new Response("Unauthorized", { status: 401 });
  const url = new URL(request.url);
  const origem = (process.env.NEXT_PUBLIC_SITE_URL || url.origin).replace(/\/$/, "");
  const hoje = hojeBrasilia();

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("lembretes_revisao_do_dia", { p_hoje: hoje });
    if (error) throw new Error(error.message);
    const lembretes = (data ?? []) as Lembrete[];

    const enviados: string[] = [];
    let falhas = 0;
    if (emailConfigurado()) {
      for (const l of lembretes) {
        if (!l.email) continue;
        const { assunto, texto } = emailRevisao({
          cliente: l.cliente, oficina: l.oficina, veiculo: l.veiculo, placa: l.placa,
          data: l.revisao_em, km: l.revisao_km, hoje,
          agenda: l.agenda_link ? `${origem}/agendar/${l.agenda_link}` : null,
          telefone: l.oficina_telefone ? formatarTelefone(l.oficina_telefone) : null,
        });
        const falha = await enviarResend(l.email, assunto, texto);
        if (falha) falhas++; else enviados.push(l.atendimento_id);
      }
      if (enviados.length) {
        const { error: e2 } = await admin.rpc("registrar_emails_revisao", { p_atendimentos: enviados });
        if (e2) console.error("lembretes-revisao registrar", e2.message);
      }
    }
    const avisos = await processarPush();

    const resumo = {
      lembretes: lembretes.length,
      oficinas: new Set(lembretes.map((l) => l.oficina_id)).size,
      emails: enviados.length,
      falhas,
      avisos,
    };
    // Sem nomes nem e-mails no log: só contagens.
    console.log("lembretes-revisao", JSON.stringify(resumo));
    return Response.json(resumo);
  } catch (e) {
    console.error("lembretes-revisao", e);
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
