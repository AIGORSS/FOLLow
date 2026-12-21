"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function resolverAlerta(id: number): Promise<void> {
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const supabase = await createClient();
  await supabase.rpc("plataforma_alerta_resolver", { p_id: id });
  revalidatePath("/plataforma", "layout");
}
