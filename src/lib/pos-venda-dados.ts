import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { linkWhatsApp } from "@/lib/validacao";
import { linkWhatsAppMensagem } from "@/lib/notificacoes";
import { janelas, mensagemGarantia, mensagemPesquisa, mensagemRevisao, voltouDepois } from "@/lib/pos-venda";

export type TipoContato = "pesquisa" | "revisao" | "garantia";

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
};

type Linha = {
  id: string; numero: number; veiculo_id: string; entregue_em: string; token_publico: string;
  garantia_ate: string | null; proxima_revisao_em: string | null; proxima_revisao_km: number | null;
  revisao_lembrada_em: string | null; garantia_avisada_em: string | null; pesquisa_enviada_em: string | null;
  clientes: { nome: string; telefone: string | null } | null;
  veiculos: { placa: string; marca: string | null; modelo: string | null } | null;
  pesquisas_satisfacao: { nota: number } | { nota: number }[] | null;
};

const temPesquisa = (p: Linha["pesquisas_satisfacao"]) => (Array.isArray(p) ? p.length > 0 : Boolean(p));

/** Contatos de pós-venda pendentes: pedir avaliação, lembrar revisão e avisar garantia. */
export async function carregarPosVenda(
  supabase: Awaited<ReturnType<typeof createClient>>, opcoes: { hoje: string; oficina: string; origem: string },
): Promise<ContatoPosVenda[]> {
  const { hoje, oficina, origem } = opcoes;
  const j = janelas(hoje);
  const { data } = await supabase
    .from("atendimentos")
    .select(
      "id, numero, veiculo_id, entregue_em, token_publico, garantia_ate, proxima_revisao_em, proxima_revisao_km, " +
      "revisao_lembrada_em, garantia_avisada_em, pesquisa_enviada_em, clientes(nome, telefone), veiculos(placa, marca, modelo), pesquisas_satisfacao(nota)",
    )
    .eq("status", "entregue")
    .or(
      `entregue_em.gte.${j.pesquisaDesde}T03:00:00Z,` +
      `and(proxima_revisao_em.gte.${j.revisaoDe},proxima_revisao_em.lte.${j.revisaoAte}),` +
      `and(garantia_ate.gte.${hoje},garantia_ate.lte.${j.garantiaAte})`,
    )
    .order("entregue_em", { ascending: false })
    .limit(500);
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

    if (!a.pesquisa_enviada_em && !temPesquisa(a.pesquisas_satisfacao) && a.entregue_em >= `${j.pesquisaDesde}T03:00:00Z`) {
      const texto = mensagemPesquisa({ ...base, link: `${origem}/a/${a.token_publico}#avaliacao` });
      contatos.push({ ...comum, tipo: "pesquisa", data: a.entregue_em, km: null, whatsapp: whats && linkWhatsAppMensagem(whats, texto) });
    }
    if (candidatosRevisao.includes(a) && !voltouDepois(a.entregue_em, porVeiculo.get(a.veiculo_id) ?? [])) {
      const texto = mensagemRevisao({ ...base, data: a.proxima_revisao_em, km: a.proxima_revisao_km, hoje });
      contatos.push({ ...comum, tipo: "revisao", data: a.proxima_revisao_em!, km: a.proxima_revisao_km, whatsapp: whats && linkWhatsAppMensagem(whats, texto) });
    }
    if (!a.garantia_avisada_em && a.garantia_ate && a.garantia_ate >= hoje && a.garantia_ate <= j.garantiaAte) {
      const texto = mensagemGarantia({ ...base, ate: a.garantia_ate, hoje });
      contatos.push({ ...comum, tipo: "garantia", data: a.garantia_ate, km: null, whatsapp: whats && linkWhatsAppMensagem(whats, texto) });
    }
  }
  return contatos;
}
