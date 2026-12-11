import { createClient } from "@/lib/supabase/server";

/** Todos os dados de uma oficina num arquivo JSON (portabilidade/LGPD). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Não encontrado", { status: 404 });
  const supabase = await createClient();
  const { data: admin } = await supabase.rpc("eh_admin_plataforma");
  if (!admin) return new Response("Não encontrado", { status: 404 });
  const { data, error } = await supabase.rpc("plataforma_exportar_oficina", { p_oficina: id });
  if (error) return new Response(error.message, { status: 400 });
  const nome = String((data as { oficina?: { nome?: string } })?.oficina?.nome ?? "oficina")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "oficina";
  const hoje = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="autosyn-${nome}-${hoje}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
