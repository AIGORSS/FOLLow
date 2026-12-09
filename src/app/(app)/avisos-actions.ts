"use server";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import {
  DIAS_AVISOS, HORAS_CRONOMETRO_ESQUECIDO, avisoAgenda, avisoComentario, avisoCronometro, avisoDesconto, avisoEtapa,
  avisoExcecao, avisoOrcamento, avisoSemChecklistSaida, ordenarAvisos, percentualDesconto, type AvisoApp, type NOMES_EXCECAO,
} from "@/lib/avisos-app";
import type { StatusOrcamento } from "@/lib/orcamento";
import type { StatusAtendimento } from "@/lib/tipos";

type Atend = { numero: number; mecanico_id: string | null; veiculos: { placa: string } | null } | null;

/**
 * Avisos do sininho para quem está logado.
 * Balcão/dono: respostas de orçamento, comentários e pedidos de peça da equipe, assinaturas, horários confirmados.
 * Mecânico: comentários de outras pessoas e carros liberados para o serviço nos carros dele.
 * Administrador, além disso: exceções (desconto acima do limite, liberações com justificativa,
 * entrega sem check-list de saída e cronômetro esquecido ligado).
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

  if (perfil.papel === "admin") avisos.push(...(await avisosExcecao(supabase, desde, nomes)));

  return ordenarAvisos(avisos);
}

type Supabase = Awaited<ReturnType<typeof exigirPerfil>>["supabase"];

async function avisosExcecao(supabase: Supabase, desde: string, nomes: Map<string, string>): Promise<AvisoApp[]> {
  const cronometroDesde = new Date(Date.now() - HORAS_CRONOMETRO_ESQUECIDO * 3_600_000).toISOString();
  const [{ data: oficina }, { data: orcamentos }, { data: excecoes }, { data: entregues }, { data: apontamentos }] = await Promise.all([
    supabase.from("oficinas").select("alerta_desconto_pct").maybeSingle(),
    supabase
      .from("orcamentos")
      .select("id, atendimento_id, enviado_em, desconto, orcamento_itens(quantidade, preco_unitario, desconto), atendimentos(numero, veiculos(placa))")
      .gte("enviado_em", desde)
      .neq("status", "rascunho")
      .limit(300),
    supabase
      .from("excecoes_atendimento")
      .select("id, atendimento_id, tipo, justificativa, created_at, autorizado_por, atendimentos(numero, veiculos(placa))")
      .gte("created_at", desde)
      .limit(100),
    supabase
      .from("atendimentos")
      .select("id, numero, entregue_em, veiculos(placa), checklists(tipo)")
      .eq("status", "entregue")
      .gte("entregue_em", desde)
      .limit(300),
    supabase
      .from("os_apontamentos")
      .select("id, inicio, mecanico_id, os_tarefas(atendimento_id, atendimentos(numero, veiculos(placa)))")
      .is("fim", null)
      .lt("inicio", cronometroDesde)
      .limit(50),
  ]);
  type At = { numero: number; veiculos: { placa: string } | null } | null;
  const avisos: AvisoApp[] = [];

  const limite = Number(oficina?.alerta_desconto_pct ?? 15);
  if (limite > 0) {
    for (const o of (orcamentos ?? []) as unknown as {
      id: string; atendimento_id: string; enviado_em: string; desconto: number;
      orcamento_itens: { quantidade: number; preco_unitario: number; desconto: number }[]; atendimentos: At;
    }[]) {
      const pct = percentualDesconto(o.desconto, o.orcamento_itens ?? []);
      if (pct > limite) avisos.push(avisoDesconto({ ...o, pct, limite }));
    }
  }
  for (const x of (excecoes ?? []) as unknown as {
    id: string; atendimento_id: string; tipo: keyof typeof NOMES_EXCECAO; justificativa: string; created_at: string;
    autorizado_por: string | null; atendimentos: At;
  }[]) {
    avisos.push(avisoExcecao({ ...x, autor: x.autorizado_por ? nomes.get(x.autorizado_por) ?? null : null }));
  }
  for (const a of (entregues ?? []) as unknown as {
    id: string; numero: number; entregue_em: string | null; veiculos: { placa: string } | null; checklists: { tipo: string }[] | null;
  }[]) {
    if (a.entregue_em && !(a.checklists ?? []).some((c) => c.tipo === "saida")) {
      avisos.push(avisoSemChecklistSaida({ ...a, entregue_em: a.entregue_em }));
    }
  }
  for (const c of (apontamentos ?? []) as unknown as {
    id: string; inicio: string; mecanico_id: string; os_tarefas: { atendimento_id: string; atendimentos: At } | null;
  }[]) {
    if (!c.os_tarefas) continue;
    avisos.push(avisoCronometro({
      id: c.id, inicio: c.inicio, mecanico: nomes.get(c.mecanico_id) ?? null,
      atendimento_id: c.os_tarefas.atendimento_id, atendimentos: c.os_tarefas.atendimentos,
    }));
  }
  return avisos;
}
