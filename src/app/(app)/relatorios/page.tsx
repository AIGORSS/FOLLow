import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { duracaoMinutos, tempoMedioMinutos, textoDuracao } from "@/lib/checklist";
import { NOMES_FORMA, type FormaPagamento } from "@/lib/os";
import { PERIODOS, diaCurto, duracaoHoras, hojeBrasilia, intervalo, pct, periodoAnterior, serieDiaria, variacao } from "@/lib/relatorios";
import { Alerta, Cabecalho, Cartao, CabecalhoPainel } from "@/components/ui";
import { Barras, Colunas, Numero } from "@/components/graficos";

export const metadata: Metadata = { title: "Indicadores" };

type Indicadores = {
  faturamento: number;
  recebimentos: number;
  por_forma: { forma: FormaPagamento; valor: number; quantidade: number }[];
  por_dia: { dia: string; valor: number }[];
  abertos: number;
  entregues: number;
  ticket_medio: number | null;
  permanencia_horas: number | null;
  com_previsao: number;
  no_prazo: number;
  orcamentos_respondidos: number;
  orcamentos_aprovados: number;
  valor_orcado: number;
  valor_aprovado: number;
  margem_pecas: number;
  top_servicos: { descricao: string; quantidade: number; valor: number }[];
  mecanicos: { nome: string; horas: number; tarefas: number; entregues?: number; voltaram?: number }[];
};

const dataBr = (dia: string) => dia.split("-").reverse().join("/");

export default async function Relatorios({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/");
  const { periodo } = await searchParams;
  const p = intervalo(periodo, hojeBrasilia());
  const ant = periodoAnterior(p);
  // Check-lists de entrada assinados no período (horário de Brasília).
  const checklistsDe = (i: { inicio: string; fim: string }) =>
    supabase.from("checklists").select("iniciado_em, finalizado_em, itens")
      .eq("tipo", "entrada").gte("finalizado_em", `${i.inicio}T00:00:00-03:00`).lte("finalizado_em", `${i.fim}T23:59:59.999-03:00`)
      .limit(2000);
  const [{ data, error }, { data: dadosAnt }, { data: cks }, { data: cksAnt }] = await Promise.all([
    supabase.rpc("indicadores", { p_inicio: p.inicio, p_fim: p.fim }),
    supabase.rpc("indicadores", { p_inicio: ant.inicio, p_fim: ant.fim }),
    checklistsDe(p),
    checklistsDe(ant),
  ]);
  type CkResumo = { iniciado_em: string | null; finalizado_em: string | null; itens: { orcado?: boolean }[] };
  const recepcao = tempoMedioMinutos((cks ?? []) as CkResumo[]);
  const recepcaoAnt = tempoMedioMinutos((cksAnt ?? []) as CkResumo[]);
  const comTempo = ((cks ?? []) as CkResumo[]).filter((c) => { const m = duracaoMinutos(c.iniciado_em, c.finalizado_em); return m != null && m <= 240; }).length;
  const orcadosDoChecklist = ((cks ?? []) as CkResumo[]).reduce((n, c) => n + c.itens.filter((i) => i.orcado).length, 0);
  const ind = data as Indicadores | null;
  const anterior = dadosAnt as Indicadores | null;
  const vs = (f: (i: Indicadores) => number | null) => {
    if (!ind || !anterior) return null;
    const a = f(ind);
    const b = f(anterior);
    return a == null || b == null ? null : variacao(Number(a), Number(b));
  };

  const aprovacaoQtd = ind ? pct(ind.orcamentos_aprovados, ind.orcamentos_respondidos) : null;
  const aprovacaoValor = ind ? pct(Number(ind.valor_aprovado), Number(ind.valor_orcado)) : null;
  const noPrazo = ind ? pct(ind.no_prazo, ind.com_previsao) : null;

  return (
    <>
      <Cabecalho titulo="Indicadores" descricao={`De ${dataBr(p.inicio)} a ${dataBr(p.fim)} · comparado com ${dataBr(ant.inicio)} a ${dataBr(ant.fim)}`} />

      <nav aria-label="Período" className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {PERIODOS.map((o) => (
          <Link
            key={o.chave}
            href={`/relatorios?periodo=${o.chave}`}
            aria-current={o.chave === p.chave ? "page" : undefined}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm font-medium ${o.chave === p.chave ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-marca-500"}`}
          >
            {o.rotulo}
          </Link>
        ))}
      </nav>

      {error || !ind ? (
        <Alerta>Não foi possível carregar os indicadores. {error?.message}</Alerta>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            <Numero rotulo="Faturamento" valor={moeda(Number(ind.faturamento))} variacao={vs((i) => Number(i.faturamento))} detalhe={`${ind.recebimentos} recebimento(s)`} />
            <Numero rotulo="Ticket médio" valor={ind.ticket_medio ? moeda(Number(ind.ticket_medio)) : "—"} variacao={vs((i) => i.ticket_medio)} detalhe="por veículo entregue" />
            <Numero rotulo="Veículos entregues" valor={ind.entregues} variacao={vs((i) => i.entregues)} detalhe={`${ind.abertos} atendimento(s) aberto(s)`} href="/atendimentos?todos=1" />
            <Numero rotulo="Tempo na oficina" valor={duracaoHoras(ind.permanencia_horas === null ? null : Number(ind.permanencia_horas))} variacao={vs((i) => i.permanencia_horas)} menorMelhor detalhe="média da entrada à entrega" />
            <Numero
              rotulo="Aprovação de orçamentos"
              valor={aprovacaoQtd === null ? "—" : `${aprovacaoQtd}%`}
              variacao={vs((i) => pct(i.orcamentos_aprovados, i.orcamentos_respondidos))}
              detalhe={ind.orcamentos_respondidos ? `${ind.orcamentos_aprovados} de ${ind.orcamentos_respondidos} respondidos` : "nenhuma resposta no período"}
            />
            <Numero
              rotulo="Valor aprovado"
              valor={aprovacaoValor === null ? "—" : `${aprovacaoValor}%`}
              detalhe={ind.orcamentos_respondidos ? `${moeda(Number(ind.valor_aprovado))} de ${moeda(Number(ind.valor_orcado))}` : "do valor orçado"}
            />
            <Numero
              rotulo="Entregas no prazo"
              valor={noPrazo === null ? "—" : `${noPrazo}%`}
              detalhe={ind.com_previsao ? `${ind.no_prazo} de ${ind.com_previsao} com previsão` : "sem previsão informada"}
            />
            <Numero rotulo="Margem em peças" valor={moeda(Number(ind.margem_pecas))} detalhe="venda − custo das peças aprovadas" />
            <Numero
              rotulo="Tempo de recepção"
              valor={textoDuracao(recepcao) ?? "—"}
              variacao={recepcao != null && recepcaoAnt != null ? variacao(recepcao, recepcaoAnt) : null}
              menorMelhor
              detalhe={comTempo ? `média de ${comTempo} check-list(s) de entrada` : "medido nos check-lists feitos a partir de agora"}
            />
            <Numero
              rotulo="Do check-list ao orçamento"
              valor={orcadosDoChecklist}
              detalhe="itens com problema incluídos no orçamento"
            />
          </div>

          <Cartao className="mb-6">
            <CabecalhoPainel titulo="Recebimentos por dia" icone="grafico" tom="violeta" className="mb-2" />
            <p className="mb-2 text-xs text-slate-500">Passe o mouse sobre uma coluna para ver o valor.</p>
            <Colunas
              titulo="Recebimentos por dia"
              dados={serieDiaria(p.inicio, p.fim, ind.por_dia)}
              formatar={moeda}
              rotuloX={diaCurto}
            />
          </Cartao>

          <div className="mb-6 grid gap-6 lg:grid-cols-2">
            <Cartao>
              <CabecalhoPainel titulo="Serviços mais vendidos" icone="chave" tom="marca" />
              <Barras
                vazio="Nenhum serviço aprovado no período."
                itens={ind.top_servicos.map((s) => ({
                  rotulo: s.descricao,
                  valor: Number(s.valor),
                  texto: moeda(Number(s.valor)),
                  detalhe: `${s.quantidade}×`,
                }))}
              />
            </Cartao>
            <Cartao>
              <CabecalhoPainel titulo="Recebido por forma de pagamento" icone="dinheiro" tom="verde" />
              <Barras
                vazio="Nenhum recebimento no período."
                itens={ind.por_forma.map((f) => ({
                  rotulo: NOMES_FORMA[f.forma] ?? f.forma,
                  valor: Number(f.valor),
                  texto: moeda(Number(f.valor)),
                  detalhe: `${f.quantidade}×`,
                }))}
              />
            </Cartao>
          </div>

          <Cartao>
            <CabecalhoPainel titulo="Produtividade da equipe" icone="relogio" tom="grafite" />
            {ind.mecanicos.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">Nenhum tempo apontado no período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-4 font-medium">Pessoa</th>
                      <th className="py-2 pr-4 text-right font-medium">Horas apontadas</th>
                      <th className="py-2 pr-4 text-right font-medium">Tarefas concluídas</th>
                      <th className="py-2 text-right font-medium" title="Carros entregues pela pessoa que voltaram à oficina em até 30 dias (possível retrabalho)">Voltaram em 30 dias</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ind.mecanicos.map((m) => (
                      <tr key={m.nome}>
                        <td className="py-2 pr-4">{m.nome}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{Number(m.horas).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                        <td className="py-2 pr-4 text-right tabular-nums">{m.tarefas}</td>
                        <td className={`py-2 text-right tabular-nums ${m.voltaram ? "font-semibold text-amber-800" : ""}`}>
                          {m.entregues ? `${m.voltaram ?? 0} de ${m.entregues}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {ind.mecanicos.length > 0 && (
              <p className="mt-3 text-xs text-slate-500">
                “Voltaram em 30 dias”: carros entregues no período, com a pessoa como responsável, que abriram novo atendimento em até 30 dias.
                Pode ser outro serviço; serve como sinal para conferir possíveis retrabalhos.
              </p>
            )}
          </Cartao>
        </>
      )}
    </>
  );
}
