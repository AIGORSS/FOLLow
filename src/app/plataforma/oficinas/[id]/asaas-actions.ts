"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ErroAsaas, linkDePagamento } from "@/lib/asaas";
import type { EstadoForm } from "@/lib/tipos";

/** Painel: gera (ou reaproveita) o link de pagamento da oficina para mandar pelo WhatsApp. */
export async function gerarCobrancaAsaas(_: EstadoForm, f: FormData): Promise<EstadoForm> {
  const oficina = String(f.get("oficina") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(oficina)) return { erro: "Oficina inválida." };
  const supabase = await createClient();
  const { data: ehAdmin } = await supabase.rpc("eh_admin_plataforma");
  if (ehAdmin !== true) return { erro: "Você não administra a plataforma." };
  const { data: u } = await supabase.auth.getUser();
  try {
    const r = await linkDePagamento(createAdminClient(), oficina, { origem: "plataforma", autor: u.user?.id ?? null });
    revalidatePath(`/plataforma/oficinas/${oficina}`);
    return { sucesso: r.nova ? `Cobrança criada: ${r.link}` : `Já havia uma cobrança em aberto: ${r.link}` };
  } catch (e) {
    return { erro: e instanceof ErroAsaas ? e.message : `Não foi possível falar com o Asaas: ${e instanceof Error ? e.message : e}` };
  }
}
