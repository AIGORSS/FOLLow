import Link from "next/link";
import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { NOMES_FORMA, type FormaPagamento } from "@/lib/os";
import { diaCurto, hojeBrasilia, intervalo, periodoAnterior, serieDiaria, variacao } from "@/lib/relatorios";
import { dataBR } from "@/lib/pos-venda";
import { formatarPlaca } from "@/lib/validacao";
import {
  NOMES_CATEGORIA, caixaDiaADia, fluxoDeCaixa, porCategoria, saldoAtendimento, situacaoDespesa, type Despesa,
} from "@/lib/financeiro";
import { Alerta, Cartao, CabecalhoPainel } from "@/components/ui";
import { Barras } from "@/components/graficos";
import { AtualizarTempoReal } from "@/components/os/tempo-real";
import { LinhaConta } from "./conta";
import { PainelCaixa, type Indicador } from "./painel-caixa";

export const metadata: Metadata = { title: "Financeiro" };

type Recebimento = { id: string; valor: number; forma: FormaPagamento; recebido_em: string; atendimento_id: string; atendimentos: { numero: number } | null };
type Aberto = {
  id: string; numero: number; status: string; created_at: string;
  clientes: { nome: string } | null; veiculos: { placa: string } | null;
  orcamentos: { status: string; total_aprovado: number | null }[]; pagamentos: { valor: number }[];
};
type Excluido = {
  id: string; tipo: "despesa" | "pagamento"; descricao: string; valor: number; data_lancamento: string | null;
  atendimento_id: string | null; excluido_em: string; perfis: { nome: string } | null;
};
type Comissao = { mecanico_id: string; nome: string; comissao_pct: number; servicos: number; base: number; valor: number };

/** Dia em Brasília (AAAA-MM-DD) de um instante. */
const diaBrasilia = (iso: string) => new Date(Date.parse(iso) - 3 * 3600 * 1000).toISOString().slice(0, 10);

export default async function Financeiro({ searchParams }: { searchParams: Promise<{ periodo?: string; salvo?: string }> }) {
  const { supabase, perfil, permissoes } = await exigirPermissao("financeiro");
  const admin = perfil.papel === "admin";
  const { periodo, salvo } = await searchParams;
  const hoje = hojeBrasilia();
  const p = intervalo(periodo ?? "mes", hoje);
  const de = new Date(`${p.inicio}T03:00:00Z`).toISOString();
  const ate = new Date(Date.parse(`${p.fim}T03:00:00Z`) + 86400000).toISOString();
  const ant = periodoAnterior(p);
  const deAnt = new Date(`${ant.inicio}T03:00:00Z`).toISOString();
  const ateAnt = new Date(Date.parse(`${ant.fim}T03:00:00Z`) + 86400000).toISOString();
  const campos = "id, descricao, categoria, valor, vencimento, pago_em, forma, observacao, fornecedores(nome)";

  const [{ data: recebidos }, { data: pagas }, { data: abertas }, { data: atendimentos }, comissoes, { data: recebidosAnt }, { data: pagasAnt }, { data: excluidos }] = await Promise.all([
    supabase.from("pagamentos").select("id, valor, forma, recebido_em, atendimento_id, atendimentos(numero)")
      .gte("recebido_em", de).lt("recebido_em", ate).order("recebido_em", { ascending: false }).limit(2000),
    supabase.from("despesas").select(campos).gte("pago_em", p.inicio).lte("pago_em", p.fim).order("pago_em", { ascending: false }).limit(2000),
    supabase.from("despesas").select(campos).is("pago_em", null).order("vencimento").limit(300),
    supabase.from("atendimentos")
      .select("id, numero, status, created_at, clientes(nome), veiculos(placa), orcamentos!inner(status, total_aprovado), pagamentos(valor)")
      .neq("status", "cancelado").in("orcamentos.status", ["aprovado", "aprovado_parcial"])
      .order("created_at", { ascending: false }).limit(1000),
    admin ? supabase.rpc("comissoes", { p_inicio: p.inicio, p_fim: p.fim }) : Promise.resolve({ data: null }),
    supabase.from("pagamentos").select("valor").gte("recebido_em", deAnt).lt("recebido_em", ateAnt).limit(5000),
    supabase.from("despesas").select("valor").gte("pago_em", ant.inicio).lte("pago_em", ant.fim).limit(5000),
    admin
      ? supabase.from("lancamentos_excluidos").select("id, tipo, descricao, valor, data_lancamento, atendimento_id, excluido_em, perfis(nome)")
          .order("excluido_em", { ascending: false }).limit(20)
      : Promise.resolve({ data: null }),
  ]);

  const entradas = (recebidos ?? []) as unknown as Recebimento[];
  const saidas = (pagas ?? []) as unknown as Despesa[];
  const contas = (abertas ?? []) as unknown as Despesa[];
  const caixa = fluxoDeCaixa(
    entradas.map((e) => ({ dia: diaBrasilia(e.recebido_em), valor: Number(e.valor) })),
    saidas.map((s) => ({ dia: s.pago_em!, valor: Number(s.valor) })),
  );
  const aReceber = ((atendimentos ?? []) as unknown as Aberto[])
    .map((a) => ({ ...a, saldo: saldoAtendimento(a.orcamentos, a.pagamentos) }))
    .filter((a) => a.saldo > 0.009);
  const totalReceber = aReceber.reduce((s, a) => s + a.saldo, 0);
  const totalPagar = contas.reduce((s, d) => s + Number(d.valor), 0);
  const vencidas = contas.filter((d) => d.vencimento < hoje);
  const categorias = porCategoria(saidas);
  const listaComissoes = ((comissoes?.data ?? []) as Comissao[]);
  const totalComissoes = listaComissoes.reduce((s, c) => s + Number(c.valor), 0);
  const porForma = new Map<FormaPagamento, number>();
  for (const e of entradas) porForma.set(e.forma, (porForma.get(e.forma) ?? 0) + Number(e.valor));

  // Indicadores do topo, comparados com o período anterior de mesmo tamanho.
  const somar = (l: { valor: number }[] | null) => (l ?? []).reduce((s, x) => s + Number(x.valor), 0);
  const entradasAnt = somar(recebidosAnt), saidasAnt = somar(pagasAnt);
  const atendimentosPagos = new Set(entradas.map((e) => e.atendimento_id)).size;
  const ticket = atendimentosPagos ? caixa.entradas / atendimentosPagos : 0;
  const totalVencidas = vencidas.reduce((s, d) => s + Number(d.valor), 0);
  const projetado = caixa.resultado + totalReceber - totalPagar;
  const margem = caixa.entradas > 0 ? Math.round((caixa.resultado / caixa.entradas) * 100) : null;
  const diasGrafico = caixaDiaADia(serieDiaria(p.inicio, p.fim, []).map((d) => d.dia), caixa.dias);
  const indicadores: Indicador[] = [
    { rotulo: "Entradas", valor: moeda(caixa.entradas), variacao: variacao(caixa.entradas, entradasAnt) },
    { rotulo: "Saídas", valor: moeda(caixa.saidas), variacao: variacao(caixa.saidas, saidasAnt), menorMelhor: true },
    { rotulo: "Ticket médio", valor: moeda(ticket), detalhe: `${atendimentosPagos} ${atendimentosPagos === 1 ? "atendimento pago" : "atendimentos pagos"}` },
    { rotulo: "A receber", valor: moeda(totalReceber), detalhe: `${aReceber.length} com saldo`, href: "#receber" },
    {
      rotulo: "A pagar", valor: moeda(totalPagar), href: "#pagar", tom: vencidas.length ? "alerta" : undefined,
      detalhe: vencidas.length ? `${moeda(totalVencidas)} vencido` : `${contas.length} em aberto`,
    },
    { rotulo: "Saldo projetado", valor: moeda(projetado), detalhe: "resultado + a receber − a pagar", tom: projetado < 0 ? "alerta" : "bom" },
  ];

  return (
    <>
      <AtualizarTempoReal oficinaId={perfil.oficina_id} tabelas={["pagamentos", "despesas"]} />
      {salvo && <div className="mb-4"><Alerta tipo="sucesso">{Number(salvo) > 1 ? `${salvo} despesas criadas (uma por mês).` : "Despesa salva."}</Alerta></div>}

      <PainelCaixa
        periodo={p.chave}
        intervaloTexto={`${dataBR(p.inicio)} a ${dataBR(p.fim)}`}
        resultado={caixa.resultado}
        variacaoResultado={variacao(caixa.resultado, entradasAnt - saidasAnt)}
        margem={margem}
        dias={diasGrafico}
        indicadores={indicadores}
      />

      <section id="pagar" className="mb-8 scroll-mt-20">
        <CabecalhoPainel titulo={`Contas a pagar · ${moeda(totalPagar)}`} icone="dinheiro" tom="vermelho" contagem={contas.length} className="mb-3"
          descricao={<>{vencidas.length ? <span className="font-medium text-red-700">{vencidas.length} vencida(s), {moeda(vencidas.reduce((s, d) => s + Number(d.valor), 0))}. </span> : null}Toque em Pagar quando a conta for quitada.</>} />
        <Cartao>
          {contas.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma conta em aberto. <Link href="/financeiro/nova" className="font-medium text-marca-700 underline">Cadastrar despesa</Link></p>
          ) : (
            <ul className="divide-y divide-slate-100">{contas.map((d) => <LinhaConta key={d.id} d={d} situacao={situacaoDespesa(d, hoje)} podeExcluir={permissoes.excluir} />)}</ul>
          )}
        </Cartao>
      </section>

      <section id="receber" className="mb-8 scroll-mt-20">
        <CabecalhoPainel titulo={`A receber · ${moeda(totalReceber)}`} icone="dinheiro" tom="verde" contagem={aReceber.length} className="mb-3"
          descricao="Orçamento aprovado ainda não pago por completo (inclui carros já entregues “fiado”)." />
        <Cartao>
          {aReceber.length === 0 ? (
            <p className="text-sm text-slate-500">Nada a receber.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {aReceber.map((a) => (
                <li key={a.id}>
                  <Link href={`/atendimentos/${a.id}`} className="flex items-center justify-between gap-3 py-3 text-sm hover:bg-slate-50">
                    <span className="min-w-0">
                      <span className="font-medium">{a.clientes?.nome ?? "Cliente"}</span>
                      {a.veiculos && <span className="ml-1 font-mono text-xs text-slate-500">{formatarPlaca(a.veiculos.placa)}</span>}
                      <span className="block text-slate-500">OS nº {a.numero}{a.status === "entregue" ? " · já entregue" : ""}</span>
                    </span>
                    <span className={`shrink-0 font-semibold tabular-nums ${a.status === "entregue" ? "text-red-700" : ""}`}>{moeda(a.saldo)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </section>

      <section id="caixa" className="mb-8 scroll-mt-20">
        <CabecalhoPainel titulo="Fluxo de caixa" icone="grafico" tom="violeta" className="mb-3" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Cartao className="overflow-x-auto">
            {caixa.dias.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum movimento no período.</p>
            ) : (
              <table className="w-full whitespace-nowrap text-sm tabular-nums [&_td+td]:pl-3 [&_th+th]:pl-3">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="py-1 font-medium">Dia</th><th className="py-1 text-right font-medium">Entrou</th><th className="py-1 text-right font-medium">Saiu</th><th className="py-1 text-right font-medium">Acumulado</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {caixa.dias.map((d) => (
                    <tr key={d.dia}>
                      <td className="py-1.5">{diaCurto(d.dia)}</td>
                      <td className="py-1.5 text-right text-green-700">{d.entradas ? moeda(d.entradas) : "—"}</td>
                      <td className="py-1.5 text-right text-red-700">{d.saidas ? moeda(d.saidas) : "—"}</td>
                      <td className={`py-1.5 text-right font-medium ${d.acumulado < 0 ? "text-red-700" : ""}`}>{moeda(d.acumulado)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Cartao>
          <div className="flex flex-col gap-4">
            <Cartao>
              <h3 className="mb-3 text-sm font-semibold">Entradas por forma de pagamento</h3>
              <Barras vazio="Sem recebimentos no período."
                itens={[...porForma.entries()].sort((a, b) => b[1] - a[1]).map(([f, v]) => ({ rotulo: NOMES_FORMA[f], valor: v, texto: moeda(v) }))} />
            </Cartao>
            <Cartao>
              <h3 className="mb-3 text-sm font-semibold">Saídas por categoria</h3>
              <Barras vazio="Sem despesas pagas no período."
                itens={categorias.map((c) => ({ rotulo: NOMES_CATEGORIA[c.categoria], valor: c.valor, texto: moeda(c.valor) }))} />
            </Cartao>
          </div>
        </div>
      </section>

      {admin && (
        <section id="comissoes" className="mb-8 scroll-mt-20">
          <CabecalhoPainel titulo={`Comissões · ${moeda(totalComissoes)}`} icone="chave" tom="marca" className="mb-3"
            descricao={<>% sobre a mão de obra (serviços aprovados) dos carros entregues no período. Defina o % de cada um em{" "}
              <Link href="/equipe" className="font-medium text-marca-700 underline">Equipe</Link>.</>} />
          <Cartao className="overflow-x-auto">
            {listaComissoes.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum mecânico na equipe.</p>
            ) : (
              <table className="w-full whitespace-nowrap text-sm tabular-nums [&_td+td]:pl-3 [&_th+th]:pl-3">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="py-1 font-medium">Mecânico</th><th className="py-1 text-right font-medium">Serviços</th><th className="py-1 text-right font-medium">Mão de obra</th><th className="py-1 text-right font-medium">%</th><th className="py-1 text-right font-medium">Comissão</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {listaComissoes.map((c) => (
                    <tr key={c.mecanico_id}>
                      <td className="py-2 font-medium">{c.nome}</td>
                      <td className="py-2 text-right">{c.servicos}</td>
                      <td className="py-2 text-right">{moeda(Number(c.base))}</td>
                      <td className="py-2 text-right">{Number(c.comissao_pct) ? `${Number(c.comissao_pct).toLocaleString("pt-BR")}%` : <span className="text-slate-400">—</span>}</td>
                      <td className="py-2 text-right font-semibold">{moeda(Number(c.valor))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Cartao>
        </section>
      )}

      <section id="pagas" className="scroll-mt-20">
        <CabecalhoPainel titulo="Despesas pagas no período" icone="nota" tom="grafite" contagem={saidas.length} className="mb-3" />
        <Cartao>
          {saidas.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma despesa paga no período.</p>
          ) : (
            <ul className="divide-y divide-slate-100">{saidas.map((d) => <LinhaConta key={d.id} d={d} situacao="paga" podeExcluir={permissoes.excluir} />)}</ul>
          )}
        </Cartao>
      </section>

      {admin && !!excluidos?.length && (
        <section id="excluidos" className="mt-8 scroll-mt-20">
          <CabecalhoPainel titulo="Lançamentos excluídos" icone="alerta" tom="vermelho" contagem={excluidos.length} className="mb-3"
            descricao={<>Despesas e pagamentos apagados por alguém da equipe (últimos 20). Quem pode excluir é definido em{" "}
              <Link href="/equipe" className="font-medium text-marca-700 underline">Equipe</Link>.</>} />
          <Cartao>
            <ul className="divide-y divide-slate-100">
              {(excluidos as unknown as Excluido[]).map((x) => (
                <li key={x.id} className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {x.atendimento_id
                        ? <Link href={`/atendimentos/${x.atendimento_id}`} className="hover:underline">{x.descricao}</Link>
                        : x.descricao}
                    </p>
                    <p className="text-slate-500">
                      {x.tipo === "despesa" ? "Despesa" : "Pagamento recebido"}
                      {x.data_lancamento && ` de ${dataBR(x.data_lancamento)}`}
                      {` · excluído por ${x.perfis?.nome ?? "pessoa removida"} em ${new Date(x.excluido_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}`}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-red-700 line-through decoration-1">{moeda(Number(x.valor))}</span>
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      )}
    </>
  );
}
