import { autorizadoPorSegredo } from "@/lib/segredo";
import { createAdminClient } from "@/lib/supabase/admin";
import { removerMidiasVencidas } from "@/lib/retencao";

// Chamado todo dia pelo agendamento "privacidade" (vercel.json): remove do Storage as fotos e
// vídeos cujo prazo de guarda venceu (Ajustes → Privacidade), em todas as oficinas.
// A expiração dos links e a anonimização de inativos rodam no próprio banco (pg_cron).
// Precisa de CRON_SECRET e SUPABASE_SECRET_KEY na Vercel.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  if (!autorizadoPorSegredo(request)) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    const admin = createAdminClient();
    const r = await removerMidiasVencidas(admin, null, { maxLotes: 50 });
    // Alertas da plataforma já resolvidos há mais de 90 dias.
    const { data: alertasApagados } = await admin.rpc("limpar_alertas_antigos");
    const resultado = { ...r, alertasApagados: Number(alertasApagados ?? 0) };
    console.log("privacidade", JSON.stringify(resultado));
    return Response.json(resultado);
  } catch (e) {
    console.error("privacidade", e);
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
