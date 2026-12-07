import { createAdminClient } from "@/lib/supabase/admin";
import { limparArquivosOrfaos, pastasDe } from "@/lib/limpeza-storage";

// Chamado diariamente pelo agendamento "limpeza-storage" (vercel.json).
// Também pode ser chamado à mão: curl -H "Authorization: Bearer $CRON_SECRET" <site>/api/limpeza/storage
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get("authorization") !== `Bearer ${segredo}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const simular = new URL(request.url).searchParams.get("simular") === "1";
  try {
    const r = await limparArquivosOrfaos(createAdminClient(), { simular });
    const resumo = { simulacao: r.simulacao, arquivos: r.arquivos.length, pastas: pastasDe(r.arquivos) };
    console.log("limpeza-storage", JSON.stringify(resumo));
    return Response.json(resumo);
  } catch (e) {
    console.error("limpeza-storage", e);
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
