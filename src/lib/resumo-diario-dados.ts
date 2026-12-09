import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { atrasado } from "@/lib/os";
import { STATUS_ENCERRADOS } from "@/lib/tipos";
import { diaDe, horaDe, limitesDoDia, precisaLembrete, somarDias } from "@/lib/agenda";
import { itensPedido, type PecaEstoque } from "@/lib/estoque";
import { carregarPecasParaOs } from "@/lib/estoque-dados";
import { carregarPosVenda } from "@/lib/pos-venda-dados";
import { NOMES_EXCECAO } from "@/lib/avisos-app";
import { semCaixaAlta } from "@/lib/texto";
import type { CarroResumo, ResumoDiario } from "@/lib/resumo-diario";

/*
 * Números do resumo diário de UMA oficina, lidos com o cliente administrativo (sem RLS).
 * Por isso toda consulta filtra explicitamente por oficina_id.
 */

type Veic = { placa: string; marca: string | null; modelo: string | null } | null;
const veiculo = (v: Veic) => semCaixaAlta([v?.marca, v?.modelo].filter(Boolean).join(" ")) || null;
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const ha = (iso: string, agora: number) => {
  const dias = Math.floor((agora - new Date(iso).getTime()) / 86_400_000);
  return dias <= 0 ? "hoje" : dias === 1 ? "há 1 dia" : `há ${dias} dias`;
};

export async function carregarResumoDiario(
  admin: SupabaseClient, oficina: { id: string; nome: string }, opcoes: { hoje: string; origem: string; agora: number },
): Promise<ResumoDiario> {
  const { hoje, origem, agora } = opcoes;
  const id = oficina.id;
  const ontem = somarDias(hoje, -1);
  const desde24h = new Date(agora - 86_400_000).toISOString();

  const [abertos, agenda, pecas, pecasOs, contas, pagamentos, excecoes, posVenda] = await Promise.all([
    admin.from("atendimentos")
      .select("id, numero, status, previsao_entrega, veiculos(placa, marca, modelo), orcamentos(status, enviado_em)")
      .eq("oficina_id", id)
      .not("status", "in", `(${STATUS_ENCERRADOS.join(",")})`)
      .order("numero")
      .limit(500),
    admin.from("agendamentos")
      .select("nome, servico, inicio, status, telefone, lembrete_enviado_em, atendimento_id")
      .eq("oficina_id", id)
      .gte("inicio", limitesDoDia(ontem).de)
      .lt("inicio", limitesDoDia(somarDias(hoje, 1)).ate)
      .order("inicio"),
    admin.from("pecas").select("id, descricao, codigo, marca, custo, estoque_atual, estoque_minimo").eq("oficina_id", id).eq("ativo", true).limit(2000),
    carregarPecasParaOs(admin, id),
    admin.from("despesas").select("valor").eq("oficina_id", id).is("pago_em", null).lte("vencimento", hoje).limit(500),
    admin.from("pagamentos").select("valor")
      .eq("oficina_id", id)
      .gte("recebido_em", limitesDoDia(ontem).de)
      .lt("recebido_em", limitesDoDia(ontem).ate)
      .limit(2000),
    admin.from("excecoes_atendimento")
      .select("tipo, created_at, autorizado_por, atendimentos(numero)")
      .eq("oficina_id", id)
      .gte("created_at", desde24h)
      .order("created_at")
      .limit(50),
    carregarPosVenda(admin, { hoje, oficina: oficina.nome, origem, oficinaId: id }),
  ]);
  for (const r of [abertos, agenda, pecas, contas, pagamentos, excecoes]) if (r.error) throw new Error(r.error.message);

  type Linha = {
    id: string; numero: number; status: string; previsao_entrega: string | null; veiculos: Veic;
    orcamentos: { status: string; enviado_em: string | null }[] | null;
  };
  const linhas = (abertos.data ?? []) as unknown as Linha[];
  const carro = (l: Linha, detalhe: string): CarroResumo =>
    ({ numero: l.numero, placa: l.veiculos?.placa ?? "", veiculo: veiculo(l.veiculos), detalhe });

  const atrasados = linhas
    .filter((l) => atrasado(l.previsao_entrega, l.status as never, agora))
    .map((l) => carro(l, `previsão ${dataHora(l.previsao_entrega!)}`));
  const orcamentosParados = linhas.flatMap((l) => {
    const o = (l.orcamentos ?? []).find((x) => x.status === "enviado" && x.enviado_em);
    return o && agora - new Date(o.enviado_em!).getTime() > 86_400_000 ? [carro(l, `enviado ${ha(o.enviado_em!, agora)}`)] : [];
  });
  const prontosAguardando = linhas.filter((l) => l.status === "pronto").map((l) => carro(l, "aguardando o cliente"));

  type Ag = { nome: string; servico: string; inicio: string; status: string; telefone: string | null; lembrete_enviado_em: string | null; atendimento_id: string | null };
  const ags = (agenda.data ?? []) as Ag[];
  const agendaHoje = ags
    .filter((a) => diaDe(a.inicio) === hoje && !["cancelado", "faltou"].includes(a.status))
    .map((a) => ({ hora: horaDe(a.inicio), nome: semCaixaAlta(a.nome), servico: a.servico }));
  const faltasOntem = ags.filter((a) => diaDe(a.inicio) === ontem && a.status === "faltou").length;
  const lembretesAmanha = ags.filter((a) => precisaLembrete(a as never, new Date(agora))).length;

  const repor = itensPedido((pecas.data ?? []) as PecaEstoque[], pecasOs);
  const soma = (xs: { valor: number }[] | null) => (xs ?? []).reduce((s, x) => s + Number(x.valor), 0);
  const conta = (t: string) => posVenda.filter((c) => c.tipo === t).length;

  type Exc = { tipo: keyof typeof NOMES_EXCECAO; autorizado_por: string | null; atendimentos: { numero: number } | null };
  const excs = (excecoes.data ?? []) as unknown as Exc[];
  const autores = [...new Set(excs.map((x) => x.autorizado_por).filter(Boolean))] as string[];
  const { data: pessoas } = autores.length
    ? await admin.from("perfis").select("id, nome").eq("oficina_id", id).in("id", autores)
    : { data: [] };
  const nomes = new Map(((pessoas ?? []) as { id: string; nome: string }[]).map((p) => [p.id, p.nome.split(" ")[0]]));
  const listaExcecoes = excs.map((x) => {
    const autor = x.autorizado_por ? nomes.get(x.autorizado_por) : null;
    return `Nº ${x.atendimentos?.numero ?? "?"} · ${NOMES_EXCECAO[x.tipo] ?? x.tipo}${autor ? ` (${autor})` : ""}`;
  });

  return {
    oficina: oficina.nome,
    dia: hoje,
    atrasados,
    orcamentosParados,
    prontosAguardando,
    agendaHoje,
    faltasOntem,
    lembretesAmanha,
    pecasPedir: repor.length,
    faltamParaOs: repor.filter((i) => i.paraOs > Math.max(0, i.saldo)).length,
    contas: { quantidade: (contas.data ?? []).length, valor: soma(contas.data as { valor: number }[]) },
    posVenda: { pesquisa: conta("pesquisa"), revisao: conta("revisao"), garantia: conta("garantia"), pendencia: conta("pendencia") },
    excecoes: listaExcecoes,
    recebidoOntem: soma(pagamentos.data as { valor: number }[]),
  };
}
