import { createAdminClient } from "@/lib/supabase/admin";
import { removerMidiasVencidas } from "@/lib/retencao";

// Chamado todo dia pelo agendamento "privacidade" (vercel.json): remove do Storage as fotos e
// vídeos cujo prazo de guarda venceu (Ajustes → Privacidade), em todas as oficinas.
// A expiração dos links e a anonimização de inativos rodam no próprio banco (pg_cron).
// Precisa de CRON_SECRET e SUPABASE_SECRET_KEY na Vercel.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    const r = await removerMidiasVencidas(createAdminClient(), null, { maxLotes: 50 });
    console.log("privacidade", JSON.stringify(r));
    return Response.json(r);
  } catch (e) {
    console.error("privacidade", e);
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
