"use server";
import { createClient } from "@/lib/supabase/server";

/** A pessoa fechou o aviso da plataforma: não mostra mais para ela. */
export async function fecharAvisoPlataforma(id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  await supabase.rpc("marcar_aviso_lido", { p_aviso: id });
}
