import { createHash, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { processarEvento, type EventoAsaas } from "@/lib/asaas";
import { registrarAlerta } from "@/lib/alertas";

// Avisos do Asaas (pagamento confirmado, vencido, estornado...). O Asaas manda no cabeçalho
// "asaas-access-token" o token cadastrado no webhook; aqui ele é conferido com ASAAS_WEBHOOK_TOKEN.
// Responder 200 rápido: depois de 15 falhas seguidas o Asaas pausa a fila.
export const dynamic = "force-dynamic";

function tokenConfere(recebido: string | null): boolean {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim();
  if (!esperado || esperado.length < 32 || !recebido) return false;
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(recebido), h(esperado));
}

export async function POST(request: Request) {
  if (!tokenConfere(request.headers.get("asaas-access-token"))) {
    return new Response("Unauthorized", { status: 401 });
  }
  let evento: EventoAsaas;
  try {
    evento = (await request.json()) as EventoAsaas;
  } catch {
    return Response.json({ ok: false, motivo: "json" }, { status: 400 });
  }
  try {
    const resultado = await processarEvento(createAdminClient(), evento);
    console.log("asaas", evento.event, evento.payment?.id, resultado);
    return Response.json({ ok: true, resultado });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("asaas", evento.event, msg);
    await registrarAlerta({ tipo: "erro", chave: "asaas-webhook", titulo: "Aviso do Asaas não foi processado", detalhe: `${evento.event} ${evento.payment?.id ?? ""}: ${msg}` });
    // 500 faz o Asaas tentar de novo mais tarde.
    return Response.json({ ok: false }, { status: 500 });
  }
}
