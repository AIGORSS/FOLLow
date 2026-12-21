"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pareceRobo } from "@/lib/robo";
import { agendarPush } from "@/lib/push";
import { esquemaPedidoOnline, LINK_AGENDA_VALIDO } from "@/lib/agenda";

/** Horários com vaga num dia (lista de instantes ISO). */
export async function horariosLivres(link: string, dia: string): Promise<string[]> {
  if (!LINK_AGENDA_VALIDO.test(link) || !z.iso.date().safeParse(dia).success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("horarios_livres_agenda", { p_link: link, p_dia: dia });
  return Array.isArray(data) ? (data as string[]) : [];
}

export type EstadoPedido = {
  estado?: "ok" | "ocupado" | "repetido" | "muitos";
  token?: string;
  erro?: string;
  campos?: Record<string, string>;
  valores?: Record<string, string>;
};

const CAMPOS = ["link", "tipo", "inicio", "nome", "telefone", "placa", "veiculo", "observacoes", "aceite"] as const;

export async function enviarPedido(_: EstadoPedido, formData: FormData): Promise<EstadoPedido> {
  const valores: Record<string, string> = {};
  for (const c of CAMPOS) {
    const v = formData.get(c);
    if (typeof v === "string") valores[c] = v;
  }
  // Campo invisível para pessoas: robôs que preenchem tudo ficam por aqui.
  if (formData.get("site")) return { erro: "Não foi possível enviar o pedido.", valores };

  const r = esquemaPedidoOnline.safeParse(valores);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { erro: campos.inicio ?? campos.tipo ?? "Confira os campos destacados.", campos, valores };
  }
  const d = r.data;
  if (await pareceRobo()) return { erro: "Não foi possível confirmar o envio. Recarregue a página e tente de novo.", valores };
  let servidor: ReturnType<typeof createAdminClient>;
  try {
    servidor = createAdminClient();
  } catch {
    return { erro: "Pedidos pela internet indisponíveis no momento. Chame a oficina pelo WhatsApp.", valores };
  }
  // O pedido só passa pelo servidor do site (depois de conferir que é uma pessoa).
  const { data, error } = await servidor.rpc("solicitar_agendamento", {
    p_link: d.link, p_inicio: d.inicio, p_tipo: d.tipo, p_nome: d.nome, p_telefone: d.telefone, p_placa: d.placa,
    p_veiculo: d.veiculo, p_observacoes: d.observacoes, p_aceite: true,
  });
  if (error) return { erro: error.message, valores };
  agendarPush();
  const resposta = data as { estado: EstadoPedido["estado"]; token?: string };
  return { estado: resposta.estado, token: resposta.token, valores };
}
