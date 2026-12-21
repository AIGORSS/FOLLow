import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { linkWhatsApp } from "@/lib/validacao";
import { linkWhatsAppMensagem } from "@/lib/notificacoes";
import { janelas, mensagemGarantia, mensagemPendencia, mensagemPesquisa, mensagemRevisao, voltouDepois } from "@/lib/pos-venda";

export type TipoContato = "pesquisa" | "revisao" | "garantia" | "pendencia";

export type ContatoPosVenda = {
  tipo: TipoContato;
  atendimentoId: string;
  numero: number;
  cliente: string;
  telefone: string | null;
  placa: string;
  veiculo: string | null;
  /** Data de referência: entrega, revisão prevista ou fim da garantia. */
  data: string;
  km: number | null;
  whatsapp: string | null;
  /** Itens que o cliente pediu para lembrar depois (tipo "pendencia"). */
  itens?: string[];
  /** Lembrete automático de revisão: quando saiu por e-mail. */
  emailEm?: string | null;
};

type Linha = {
  id: string; numero: number; veiculo_id: string; entregue_em: string; token_publico: string;
  garantia_ate: string | null; proxima_revisao_em: string | null; proxima_revisao_km: number | null;
  revisao_lembrada_em: string | null; revisao_email_em: string | null; garantia_avisada_em: string | null; pesquisa_enviada_em: string | null;
  clientes: { nome: string; telefone: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
  pesquisas_satisfacao: { nota: number } | { nota: number }[] | null;
};

const temPesquisa = (p: Linha["pesquisas_satisfacao"]) => (Array.isArray(p) ? p.length > 0 : Boolean(p));

/**
 * Contatos de pós-venda pendentes: pedir avaliação, lembrar revisão e avisar garantia.
 * Com o cliente da sessão, o RLS limita à oficina; com o cliente administrativo, passe `oficinaId`.
 */
export async function carregarPosVenda(
  supabase: SupabaseClient, opcoes: { hoje: string; oficina: string; origem: string; oficinaId?: string; agendaLink?: string | null },
): Promise<ContatoPosVenda[]> {
  const { hoje, oficina, origem, oficinaId } = opcoes;
  const agenda = opcoes.agendaLink ? `${origem}/agendar/${opcoes.agendaLink}` : null;
  const j = janelas(hoje);
  let consulta = supabase
    .from("atendimentos")
    .select(
      "id, numero, veiculo_id, entregue_em, token_publico, garantia_ate, proxima_revisao_em, proxima_revisao_km, " +
      "revisao_lembrada_em, revisao_email_em, garantia_avisada_em, pesquisa_enviada_em, clientes(nome, telefone), veiculos(placa, marca, modelo), pesquisas_satisfacao(nota)",
    )
    .eq("status", "entregue")
    .or(
      `entregue_em.gte.${j.pesquisaDesde}T03:00:00Z,` +
      `and(proxima_revisao_em.gte.${j.revisaoDe},proxima_revisao_em.lte.${j.revisaoAte}),` +
      `and(garantia_ate.gte.${hoje},garantia_ate.lte.${j.garantiaAte})`,
    )
    .order("entregue_em", { ascending: false })
    .limit(500);
  if (oficinaId) consulta = consulta.eq("oficina_id", oficinaId);
  const { data } = await consulta;
  const linhas = (data ?? []) as unknown as Linha[];

  // Para a revisão: o carro já voltou à oficina depois dessa entrega?
  const candidatosRevisao = linhas.filter((a) =>
    !a.revisao_lembrada_em && a.proxima_revisao_em && a.proxima_revisao_em >= j.revisaoDe && a.proxima_revisao_em <= j.revisaoAte);
  const ids = [...new Set(candidatosRevisao.map((a) => a.veiculo_id))];
  const { data: visitas } = ids.length
    ? await supabase.from("atendimentos").select("veiculo_id, created_at").in("veiculo_id", ids).neq("status", "cancelado")
    : { data: [] };
  const porVeiculo = new Map<string, string[]>();
  for (const v of (visitas ?? []) as { veiculo_id: string; created_at: string }[]) {
    porVeiculo.set(v.veiculo_id, [...(porVeiculo.get(v.veiculo_id) ?? []), v.created_at]);
  }

  const contatos: ContatoPosVenda[] = [];
  for (const a of linhas) {
    const cliente = a.clientes?.nome ?? "Cliente";
    const placa = a.veiculos?.placa ?? "";
    const veiculo = [a.veiculos?.marca, a.veiculos?.modelo].filter(Boolean).join(" ") || null;
    const whats = linkWhatsApp(a.clientes?.telefone);
    const base = { cliente, oficina, veiculo, placa };
    const comum = { atendimentoId: a.id, numero: a.numero, cliente, telefone: a.clientes?.telefone ?? null, placa, veiculo };

    if (!a.pesquisa_enviada_em && !temPesquisa(a.pesquisas_satisfacao) && a.entregue_em >= `${j.pesquisaDesde}T03:00:00Z`
      && a.entregue_em < `${j.pesquisaAntesDe}T03:00:00Z`) {
      const texto = mensagemPesquisa({ ...base, link: `${origem}/a/${a.token_publico}#avaliacao` });
      contatos.push({ ...comum, tipo: "pesquisa", data: a.entregue_em, km: null, whatsapp: whats && linkWhatsAppMensagem(whats, texto) });
    }
    if (candidatosRevisao.includes(a) && !voltouDepois(a.entregue_em, porVeiculo.get(a.veiculo_id) ?? [])) {
      const texto = mensagemRevisao({ ...base, data: a.proxima_revisao_em, km: a.proxima_revisao_km, hoje, agenda });
      contatos.push({
        ...comum, tipo: "revisao", data: a.proxima_revisao_em!, km: a.proxima_revisao_km,
        whatsapp: whats && linkWhatsAppMensagem(whats, texto), emailEm: a.revisao_email_em,
      });
    }
    if (!a.garantia_avisada_em && a.garantia_ate && a.garantia_ate >= hoje && a.garantia_ate <= j.garantiaAte) {
      const texto = mensagemGarantia({ ...base, ate: a.garantia_ate, hoje });
      contatos.push({ ...comum, tipo: "garantia", data: a.garantia_ate, km: null, whatsapp: whats && linkWhatsAppMensagem(whats, texto) });
    }
  }

  // O que o cliente deixou para depois ("lembrar depois" no orçamento).
  const { data: comPendencia } = await supabase
    .from("atendimentos")
    .select("id, numero, veiculo_id, entregue_em, clientes(nome, telefone), veiculos(placa, marca, modelo), orcamentos!inner(orcamento_itens!inner(descricao, lembrar_depois))")
    .eq("status", "entregue")
    .is("pendencias_lembradas_em", null)
    .gte("entregue_em", `${j.pendenciaDe}T03:00:00Z`)
    .lt("entregue_em", `${j.pendenciaAte}T03:00:00Z`)
    .eq("orcamentos.orcamento_itens.lembrar_depois", true)
    .limit(300);
  type LinhaPendencia = {
    id: string; numero: number; veiculo_id: string; entregue_em: string;
    clientes: { nome: string; telefone: string | null } | null;
    veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
    orcamentos: { orcamento_itens: { descricao: string; lembrar_depois: boolean }[] }[];
  };
  const pendencias = (comPendencia ?? []) as unknown as LinhaPendencia[];
  const veiculosPend = [...new Set(pendencias.map((a) => a.veiculo_id))];
  const { data: voltas } = veiculosPend.length
    ? await supabase.from("atendimentos").select("veiculo_id, created_at").in("veiculo_id", veiculosPend).neq("status", "cancelado")
    : { data: [] };
  for (const a of pendencias) {
    const visitas = ((voltas ?? []) as { veiculo_id: string; created_at: string }[]).filter((v) => v.veiculo_id === a.veiculo_id).map((v) => v.created_at);
    if (voltouDepois(a.entregue_em, visitas)) continue;
    const itens = [...new Set(a.orcamentos.flatMap((o) => o.orcamento_itens.filter((i) => i.lembrar_depois).map((i) => i.descricao)))];
    if (!itens.length) continue;
    const cliente = a.clientes?.nome ?? "Cliente";
    const placa = a.veiculos?.placa ?? "";
    const veiculo = [a.veiculos?.marca, a.veiculos?.modelo].filter(Boolean).join(" ") || null;
    const whats = linkWhatsApp(a.clientes?.telefone);
    const texto = mensagemPendencia({ cliente, oficina, veiculo, placa, itens });
    contatos.push({
      tipo: "pendencia", atendimentoId: a.id, numero: a.numero, cliente, telefone: a.clientes?.telefone ?? null, placa, veiculo,
      data: a.entregue_em, km: null, itens, whatsapp: whats && linkWhatsAppMensagem(whats, texto),
    });
  }
  return contatos;
}
