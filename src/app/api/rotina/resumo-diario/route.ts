import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigurado, enviarResend } from "@/lib/notificacoes-email";
import { hojeBrasilia } from "@/lib/relatorios";
import { carregarResumoDiario } from "@/lib/resumo-diario-dados";
import { temPendencias, textoResumo } from "@/lib/resumo-diario";

// Chamado todo dia às 7h (Brasília) pelo agendamento "resumo-diario" (vercel.json).
// Precisa de CRON_SECRET, SUPABASE_SECRET_KEY, RESEND_API_KEY e EMAIL_REMETENTE na Vercel.
// À mão: curl -H "Authorization: Bearer $CRON_SECRET" "<site>/api/rotina/resumo-diario?simular=1"
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const url = new URL(request.url);
  const simular = url.searchParams.get("simular") === "1";
  if (!emailConfigurado() && !simular) return Response.json({ enviado: 0, motivo: "e-mail não configurado" });

  const origem = (process.env.NEXT_PUBLIC_SITE_URL || url.origin).replace(/\/$/, "");
  const agora = Date.now();
  const hoje = hojeBrasilia(new Date(agora));
  const resultado: { oficina: string; destinatarios: number; enviados: number; erro?: string; pulado?: string }[] = [];

  try {
    const admin = createAdminClient();
    const { data: oficinas, error } = await admin.from("oficinas").select("id, nome").eq("resumo_diario", true).limit(1000);
    if (error) throw new Error(error.message);

    for (const oficina of oficinas ?? []) {
      try {
        const { data: donos } = await admin
          .from("perfis").select("email").eq("oficina_id", oficina.id).eq("papel", "admin").eq("ativo", true);
        const emails = [...new Set((donos ?? []).map((d) => d.email as string | null).filter(Boolean))] as string[];
        if (!emails.length) { resultado.push({ oficina: oficina.id, destinatarios: 0, enviados: 0, pulado: "sem e-mail" }); continue; }

        const resumo = await carregarResumoDiario(admin, oficina, { hoje, origem, agora });
        if (!temPendencias(resumo)) { resultado.push({ oficina: oficina.id, destinatarios: emails.length, enviados: 0, pulado: "nada a relatar" }); continue; }

        const { assunto, texto } = textoResumo(resumo, `${origem}/`);
        let enviados = 0;
        let erro: string | undefined;
        if (!simular) {
          for (const para of emails) {
            const falha = await enviarResend(para, assunto, texto);
            if (falha) erro = falha; else enviados++;
          }
        }
        resultado.push({ oficina: oficina.id, destinatarios: emails.length, enviados, ...(erro ? { erro } : {}) });
      } catch (e) {
        resultado.push({ oficina: oficina.id, destinatarios: 0, enviados: 0, erro: e instanceof Error ? e.message : String(e) });
      }
    }
  } catch (e) {
    console.error("resumo-diario", e);
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }

  // Sem e-mails nem nomes no log: só ids e contagens.
  console.log("resumo-diario", JSON.stringify({ simular, resultado }));
  return Response.json({ simular, resultado });
}
