"use server";

import { redirect } from "next/navigation";
import { exigirPerfil } from "@/lib/sessao";
import { createAdminClient } from "@/lib/supabase/admin";
import { ErroAsaas, linkDePagamento } from "@/lib/asaas";
import { CICLOS } from "@/lib/licenca";

export type EstadoPagamento = { erro?: string };

/** Admin da oficina pede o link de pagamento do Asaas e vai direto para ele. */
export async function pagarAssinatura(_: EstadoPagamento, form: FormData): Promise<EstadoPagamento> {
  const { perfil, userId, suporte } = await exigirPerfil();
  if (suporte) return { erro: "No modo suporte não é possível pagar pela oficina." };
  if (perfil.papel !== "admin") return { erro: "Só quem administra a oficina pode pagar a assinatura." };
  if (perfil.oficinas?.demo) return { erro: "Na demonstração o pagamento fica desligado." };
  const meses = Number(form.get("meses"));
  if (!CICLOS.some((c) => c.meses === meses)) return { erro: "Escolha o período." };

  let link: string;
  try {
    ({ link } = await linkDePagamento(createAdminClient(), perfil.oficina_id, {
      meses, documento: String(form.get("documento") ?? "") || null, origem: "oficina", autor: userId,
    }));
  } catch (e) {
    console.error("pagarAssinatura", e);
    return { erro: e instanceof ErroAsaas ? e.message : "Não foi possível gerar o pagamento agora. Tente de novo em alguns minutos." };
  }
  redirect(link);
}
