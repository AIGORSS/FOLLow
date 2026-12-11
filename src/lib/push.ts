import "server-only";
import { after } from "next/server";
import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { montarPayloadPush, type ItemFilaPush } from "@/lib/push-comum";

/**
 * Notificações no celular/computador (Web Push).
 * Precisa na Vercel de: VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY (geradas na tela /plataforma)
 * e SUPABASE_SECRET_KEY (para ler a fila de avisos de todas as oficinas).
 */
export const chavePublicaPush = () => process.env.VAPID_PUBLIC_KEY?.trim() || null;

export const pushConfigurado = () =>
  Boolean(chavePublicaPush() && process.env.VAPID_PRIVATE_KEY?.trim() && process.env.SUPABASE_SECRET_KEY?.trim() && process.env.NEXT_PUBLIC_SUPABASE_URL);

/** Quem envia: o endereço do site (o serviço de push usa para contato em caso de abuso). */
function assunto() {
  const site = (process.env.VAPID_SUBJECT || process.env.NEXT_PUBLIC_SITE_URL || "https://autosyn.vercel.app").trim();
  return site.startsWith("mailto:") || site.startsWith("https://") ? site : "https://autosyn.vercel.app";
}

/** Entrega os avisos da fila. Retorna quantos avisos saíram. */
export async function processarPush(): Promise<number> {
  if (!pushConfigurado()) return 0;
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("reservar_push", { p_limite: 50 });
  if (error) {
    console.error("[push] fila", error.message);
    return 0;
  }
  const itens = (data ?? []) as ItemFilaPush[];
  if (!itens.length) return 0;

  const vapid = { subject: assunto(), publicKey: chavePublicaPush()!, privateKey: process.env.VAPID_PRIVATE_KEY!.trim() };
  const enviados: string[] = [];
  const mortos = new Set<string>();
  const ok = new Set<string>();

  await Promise.all(itens.map(async (item) => {
    const payload = JSON.stringify(montarPayloadPush(item));
    let entregue = false;
    let pendente = false;
    for (const ins of item.inscricoes) {
      try {
        await webpush.sendNotification(
          { endpoint: ins.endpoint, keys: { p256dh: ins.p256dh, auth: ins.auth } },
          payload,
          { vapidDetails: vapid, TTL: 12 * 3600, urgency: "high", timeout: 10_000 },
        );
        entregue = true;
        ok.add(ins.endpoint);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // 404/410: o aparelho desativou os avisos ou o navegador foi reinstalado.
        if (status === 404 || status === 410) mortos.add(ins.endpoint);
        else {
          pendente = true;
          console.error("[push] falha", status ?? "", (e as Error).message.slice(0, 200));
        }
      }
    }
    // Sai da fila se chegou a algum aparelho, ou se não sobrou aparelho para tentar de novo.
    if (entregue || !pendente) enviados.push(item.id);
  }));

  const { error: e2 } = await supabase.rpc("concluir_push", {
    p_enviados: enviados, p_endpoints_mortos: [...mortos], p_endpoints_ok: [...ok],
  });
  if (e2) console.error("[push] concluir", e2.message);
  return enviados.length;
}

/**
 * Entrega os avisos pendentes depois da resposta (não atrasa a tela).
 * Chamado nas ações que geram avisos e ao abrir páginas do app.
 */
export function agendarPush() {
  if (!pushConfigurado()) return;
  after(async () => {
    try {
      await processarPush();
    } catch (e) {
      console.error("[push]", (e as Error).message);
    }
  });
}
