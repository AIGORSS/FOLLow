import "server-only";
import type { createClient } from "@/lib/supabase/server";
import type { MidiaChecklist } from "@/lib/tipos";

type Cliente = Awaited<ReturnType<typeof createClient>>;

/** URLs assinadas (1 h) das fotos e assinatura de um check-list, para usuários logados. */
export async function carregarMidia(
  supabase: Cliente, checklistId: string, assinaturaPath: string | null, assinaturaDados: string | null = null,
) {
  const { data: fotos } = await supabase
    .from("checklist_fotos")
    .select("id, path, legenda, referencia")
    .eq("checklist_id", checklistId)
    .order("created_at");
  const caminhos = [...(fotos ?? []).map((f) => f.path), ...(assinaturaPath ? [assinaturaPath] : [])];
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("checklists").createSignedUrls(caminhos, 3600)
    : { data: [] };
  const urlDe = (p: string) => assinadas?.find((a) => a.path === p)?.signedUrl ?? null;

  const midia: MidiaChecklist & { fotos: { id: string; url: string; legenda: string | null; referencia: string | null }[] } = {
    fotos: (fotos ?? [])
      .map((f) => ({
        id: f.id as string, url: urlDe(f.path) ?? "", legenda: f.legenda as string | null, referencia: f.referencia as string | null,
      }))
      .filter((f) => f.url),
    // Assinatura remota fica inline (data URL), sem arquivo no Storage.
    assinatura: assinaturaPath ? urlDe(assinaturaPath) : assinaturaDados,
  };
  return midia;
}
