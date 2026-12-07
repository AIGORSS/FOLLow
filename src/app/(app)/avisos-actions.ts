"use server";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import {
  DIAS_AVISOS, avisoAgenda, avisoComentario, avisoEtapa, avisoOrcamento, ordenarAvisos, type AvisoApp,
} from "@/lib/avisos-app";
import type { StatusOrcamento } from "@/lib/orcamento";
import type { StatusAtendimento } from "@/lib/tipos";

type Atend = { numero: number; mecanico_id: string | null; veiculos: { placa: string } | null } | null;

/**
 * Avisos do sininho para quem está logado.
 * Balcão/dono: respostas de orçamento, comentários e pedidos de peça da equipe, assinaturas, horários confirmados.
 * Mecânico: comentários de outras pessoas e carros liberados para o serviço nos carros dele.
 */
export async function carregarAvisosApp(): Promise<AvisoApp[]> {
  const { supabase, perfil } = await exigirPerfil();
  const desde = new Date(Date.now() - DIAS_AVISOS * 86400000).toISOString();
  const editor = podeEditarCadastros(perfil.papel);
  const avisos: AvisoApp[] = [];

  const [{ data: pessoas }, { data: eventos }] = await Promise.all([
    supabase.from("perfis").select("id, nome"),
    supabase
      .from("eventos_atendimento")
      .select("id, atendimento_id, tipo, status, texto, autor_id, created_at, atendimentos(numero, mecanico_id, veiculos(placa))")
      .in("tipo", editor ? ["comentario"] : ["comentario", "status"])
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(150),
  ]);
  const nomes = new Map((pessoas ?? []).map((p) => [p.id as string, p.nome as string]));

  for (const e of (eventos ?? []) as unknown as {
    id: string; atendimento_id: string; tipo: "comentario" | "status"; status: StatusAtendimento | null;
    texto: string | null; autor_id: string | null; created_at: string; atendimentos: Atend;
  }[]) {
    if (e.autor_id === perfil.id) continue; // o que eu mesmo fiz não vira aviso
    if (!editor && e.atendimentos?.mecanico_id !== perfil.id) continue;
    if (e.tipo === "comentario") {
      avisos.push(avisoComentario({ ...e, autor: e.autor_id ? nomes.get(e.autor_id) ?? null : null }));
    } else if (e.status === "em_execucao") {
      avisos.push(avisoEtapa({ ...e, status: e.status }));
    }
  }

  if (editor) {
    const [{ data: orcamentos }, { data: agenda }] = await Promise.all([
      supabase
        .from("orcamentos")
        .select("id, atendimento_id, status, respondido_em, resposta_nome, atendimentos(numero, mecanico_id, veiculos(placa))")
        .gte("respondido_em", desde)
        .in("status", ["aprovado", "aprovado_parcial", "recusado"])
        .order("respondido_em", { ascending: false })
        .limit(50),
      supabase
        .from("agendamentos")
        .select("id, nome, inicio, servico, confirmado_em")
        .eq("confirmado_pelo_cliente", true)
        .gte("confirmado_em", desde)
        .order("confirmado_em", { ascending: false })
        .limit(50),
    ]);
    for (const o of (orcamentos ?? []) as unknown as {
      id: string; atendimento_id: string; status: StatusOrcamento; respondido_em: string; resposta_nome: string | null; atendimentos: Atend;
    }[]) avisos.push(avisoOrcamento(o));
    for (const a of (agenda ?? []) as { id: string; nome: string; inicio: string; servico: string; confirmado_em: string }[]) {
      avisos.push(avisoAgenda(a));
    }
  }

  return ordenarAvisos(avisos);
}
