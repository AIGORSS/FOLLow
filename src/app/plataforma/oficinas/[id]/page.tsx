import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { ESTADOS, FORMAS_PAGAMENTO, MODULOS, dataBR, faixaSaude, mensagemCobranca, nomeCiclo, prazoTexto, ultimoAcessoTexto, usoPct, usoTexto, type EstadoLicenca, type Saude } from "@/lib/licenca";
import { formatarTelefone, linkWhatsApp } from "@/lib/validacao";
import { NOMES_PAPEIS, type Papel } from "@/lib/tipos";
import { Cartao, Etiqueta, CabecalhoPainel } from "@/components/ui";
import { descontosDe, type Config, type Plano } from "../../tipos";
import { FormAplicarCupom, FormEncerrar, FormPreco, FormSuporte } from "../../gestao-forms";
import { ExcluirPagamento, FormBloqueio, FormLicenca, FormNota, FormPagamento } from "./forms";
import { GerarCobrancaAsaas } from "./asaas";
import { asaasLigado } from "@/lib/asaas";

type CobrancaAsaas = { asaas_id: string; valor: number; meses: number; vencimento: string; status: string; forma: string | null; pago_em: string | null; origem: string; link: string };
const STATUS_ASAAS: Record<string, { rotulo: string; cor: "cinza" | "laranja" | "verde" | "vermelho" }> = {
  pendente: { rotulo: "em aberto", cor: "laranja" }, vencida: { rotulo: "vencida", cor: "vermelho" }, pago: { rotulo: "paga", cor: "verde" },
  cancelada: { rotulo: "cancelada", cor: "cinza" }, estornada: { rotulo: "estornada", cor: "vermelho" },
};

export const metadata: Metadata = { title: "Plataforma · oficina" };

type Detalhe = {
  id: string; nome: string; cidade: string | null; telefone: string | null; cnpj: string | null; email: string | null;
  acesso: string; criada_em: string; mensagem: string | null;
  plano_id: string | null; plano: string | null; preco_mensal: number | null; modulos: string[] | null;
  licenca_ate: string | null; dias: number | null; em_teste: boolean; licenca_estado: EstadoLicenca;
  bloqueada: boolean; bloqueio_motivo: string | null;
  usuarios: number; max_usuarios: number | null; atendimentos_mes: number; max_atendimentos_mes: number | null;
  atendimentos_total: number; armazenamento_mb: number; max_armazenamento_mb: number | null; ultimo_uso: string | null;
  preco_plano: number | null; preco_especial: number | null; desconto_pct: number | null; desconto_ate: string | null;
  desconto_motivo: string | null; ciclo_meses: number; valor_ciclo: number | null; cobrado_em: string | null;
  codigo_indicacao: string | null; indicada_por: { id: string; nome: string } | null; indicacao_creditada_em: string | null;
  indicou: { id: string; nome: string; creditada: boolean }[];
  saude: Saude | null; semanas: { inicio: string; atendimentos: number; dias_ativos: number }[] | null;
  equipe: { nome: string; email: string; papel: Papel; ativo: boolean; ultimo_acesso: string | null }[];
  pagamentos: { id: string; valor: number; meses: number; pago_em: string; forma: string; observacao: string | null; validade_nova: string }[];
  eventos: { tipo: string; detalhe: string; em: string }[];
};

const quando = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

function Barra({ rotulo, uso, limite, unidade = "" }: { rotulo: string; uso: number; limite: number | null; unidade?: string }) {
  const pct = usoPct(uso, limite);
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="text-slate-600">{rotulo}</span><span className="font-semibold">{usoTexto(uso, limite, unidade)}</span></div>
      {limite != null && (
        <div className="mt-1 h-2 rounded-full bg-slate-100">
          <div className={`h-2 rounded-full ${pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export default async function DetalheOficina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await obterSessao();
  const ligado = asaasLigado();
  const [{ data }, { data: planos }, { data: cfg }, { data: asaas }] = await Promise.all([
    supabase.rpc("plataforma_oficina", { p_oficina: id }),
    ligado ? supabase.rpc("plataforma_asaas_cobrancas", { p_oficina: id }) : Promise.resolve({ data: [] }),
    supabase.rpc("plataforma_planos"),
    supabase.rpc("plataforma_ler_config"),
  ]);
  const config = cfg as Config | null;
  const cobrancas = (asaas ?? []) as CobrancaAsaas[];
  const o = data as Detalhe | null;
  if (!o) notFound();
  const estado = ESTADOS[o.licenca_estado];
  const zap = linkWhatsApp(o.telefone);
  const responsavel = o.equipe.find((p) => p.papel === "admin");
  const msg = mensagemCobranca({
    nome: o.nome, responsavel: responsavel?.nome, estado: o.licenca_estado, ate: o.licenca_ate, em_teste: o.em_teste,
    valor: o.valor_ciclo, meses: o.ciclo_meses, pix: config?.chave_pix,
  });
  const semanas = o.semanas ?? [];
  const maxSemana = Math.max(1, ...semanas.map((w) => w.atendimentos));
  const fx = faixaSaude(o.saude?.nota);
  const ajustado = o.preco_especial != null || o.desconto_pct != null;
  const forma = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f.valor, f.rotulo])) as Record<string, string>;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/plataforma/oficinas" className="text-sm font-semibold text-slate-600 hover:text-slate-900">← Oficinas</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{o.nome}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {o.cidade ?? "Cidade não informada"} · cliente desde {dataBR(o.criada_em)}
            {o.ultimo_uso ? ` · último uso ${new Date(o.ultimo_uso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta cor={estado.cor}>{estado.rotulo}</Etiqueta>
          {zap && (
            <a href={`${zap}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
              className="botao-3d botao-3d-claro flex min-h-10 items-center rounded-lg border border-green-300 bg-white px-3 text-sm font-semibold text-green-800 hover:bg-green-50">
              WhatsApp {formatarTelefone(o.telefone)}
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao className="lg:col-span-2">
          <CabecalhoPainel titulo="Licença" icone="chave" tom="marca" className="mb-0" />
          <p className="mt-1 text-sm text-slate-600">
            {o.plano ?? "Sem plano"} · {o.em_teste ? "teste grátis" : `${moeda(o.preco_mensal)}/mês${o.ciclo_meses > 1 ? ` (${nomeCiclo(o.ciclo_meses).toLowerCase()} ${moeda(o.valor_ciclo)})` : ""}`} ·{" "}
            {o.licenca_ate ? `válida até ${dataBR(o.licenca_ate)} (${prazoTexto(o.dias)})` : "sem vencimento"}
          </p>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">Plano e validade</h3>
              <FormLicenca oficina={o.id} planos={(planos ?? []) as Plano[]} plano={o.plano_id} ate={o.licenca_ate} emTeste={o.em_teste} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">Registrar pagamento</h3>
              <FormPagamento oficina={o.id} preco={o.preco_mensal} ate={o.licenca_ate} />
              {o.cobrado_em && <p className="mt-2 text-xs text-slate-500">Cobrança enviada em {quando(o.cobrado_em)}.</p>}
            </div>
          </div>
        </Cartao>

        <div className="flex flex-col gap-4">
          <Cartao>
            <CabecalhoPainel titulo="Uso do plano" icone="grafico" tom="violeta" className="mb-0" />
            <div className="mt-3 flex flex-col gap-3">
              <Barra rotulo="Usuários ativos" uso={o.usuarios} limite={o.max_usuarios} />
              <Barra rotulo="Atendimentos no mês" uso={o.atendimentos_mes} limite={o.max_atendimentos_mes} />
              <Barra rotulo="Fotos e vídeos" uso={Math.round(o.armazenamento_mb)} limite={o.max_armazenamento_mb} unidade=" MB" />
              <p className="text-xs text-slate-500">{o.atendimentos_total} atendimentos desde o início.</p>
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-700">Módulos</h3>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {MODULOS.map((m) => {
                const tem = !o.modulos || o.modulos.includes(m.valor);
                return <li key={m.valor}><Etiqueta cor={tem ? "verde" : "cinza"}>{tem ? "✓" : "✕"} {m.rotulo}</Etiqueta></li>;
              })}
            </ul>
          </Cartao>
          <Cartao>
            <CabecalhoPainel titulo="Bloqueio" icone="alerta" tom="vermelho" className="mb-3" />
            <FormBloqueio oficina={o.id} bloqueada={o.bloqueada} motivo={o.bloqueio_motivo} />
          </Cartao>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao>
          <CabecalhoPainel titulo="Preço e cobrança" icone="dinheiro" tom="verde" className="mb-0" />
          <p className="mt-1 text-sm text-slate-600">
            {ajustado
              ? <>Plano {moeda(o.preco_plano)} → <strong>{moeda(o.preco_mensal)}/mês</strong>{o.desconto_pct ? ` (−${o.desconto_pct}% até ${dataBR(o.desconto_ate)})` : ""}{o.desconto_motivo ? ` · ${o.desconto_motivo}` : ""}</>
              : <>Preço do plano: {moeda(o.preco_plano)}/mês</>}
          </p>
          <div className="mt-3 flex flex-col gap-4">
            <FormPreco oficina={o.id} precoPlano={o.preco_plano} precoEspecial={o.preco_especial} descontoPct={o.desconto_pct}
              descontoAte={o.desconto_ate} motivo={o.desconto_motivo} ciclo={o.ciclo_meses} descontos={descontosDe(config)} />
            <div className="border-t border-slate-100 pt-3"><FormAplicarCupom oficina={o.id} /></div>
          </div>
        </Cartao>

        <Cartao>
          <div className="flex items-start justify-between gap-2">
            <CabecalhoPainel titulo="Saúde" icone="alvo" tom="verde" className="mb-0" />
            {o.saude && <Etiqueta cor={fx.cor}>{o.saude.nota} · {fx.rotulo}</Etiqueta>}
          </div>
          {o.saude && (
            <ul className="mt-2 space-y-1 text-sm text-slate-700">
              <li>{ultimoAcessoTexto(o.saude.dias_sem_acesso)}</li>
              <li>{o.saude.atendimentos_7d} atendimentos nos últimos 7 dias</li>
              <li>{o.saude.usuarios_ativos_7d} de {o.saude.equipe} pessoas da equipe usaram na semana</li>
              <li>usou o app em {o.saude.dias_ativos_14d} dos últimos 14 dias</li>
            </ul>
          )}
          <h3 className="mt-4 text-sm font-semibold text-slate-700">Atendimentos por semana</h3>
          <div className="mt-2 flex h-28 items-end gap-1" role="img" aria-label="Atendimentos abertos por semana nas últimas 12 semanas">
            {semanas.map((w) => (
              <div key={w.inicio} className="flex h-full flex-1 flex-col justify-end" title={`Semana de ${dataBR(w.inicio)}: ${w.atendimentos} atendimentos, ${w.dias_ativos} dias com acesso`}>
                <div className={`w-full rounded-t ${w.dias_ativos ? "bg-marca-500" : "bg-slate-300"}`} style={{ height: `${Math.max(w.atendimentos ? 4 : 2, (w.atendimentos / maxSemana) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-500">
            <span>{semanas[0] ? dataBR(semanas[0].inicio).slice(0, 5) : ""}</span><span>esta semana</span>
          </div>
        </Cartao>

        <Cartao>
          <CabecalhoPainel titulo="Indicação" icone="festa" tom="violeta" className="mb-0" />
          {o.codigo_indicacao && <p className="mt-1 text-sm">Código: <span className="font-mono font-semibold">{o.codigo_indicacao}</span></p>}
          {o.indicada_por && (
            <p className="mt-2 text-sm text-slate-700">
              Indicada por <Link href={`/plataforma/oficinas/${o.indicada_por.id}`} className="font-semibold hover:underline">{o.indicada_por.nome}</Link>
              {o.indicacao_creditada_em ? ` · bônus creditado em ${dataBR(o.indicacao_creditada_em)}` : " · bônus sai no 1º pagamento"}
            </p>
          )}
          {o.indicou.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1 text-sm">
              <li className="text-xs font-semibold uppercase tracking-wide text-slate-500">Indicou</li>
              {o.indicou.map((x) => (
                <li key={x.id} className="flex justify-between gap-2">
                  <Link href={`/plataforma/oficinas/${x.id}`} className="hover:underline">{x.nome}</Link>
                  <Etiqueta cor={x.creditada ? "verde" : "cinza"}>{x.creditada ? "pagou" : "em teste"}</Etiqueta>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-slate-500">Ainda não indicou ninguém.</p>}
        </Cartao>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao>
          <CabecalhoPainel titulo="Equipe" icone="pessoas" tom="marca" className="mb-0" />
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {o.equipe.map((p) => (
              <li key={p.email} className={p.ativo ? "" : "text-slate-400"}>
                <p className="font-medium">{p.nome} <span className="font-normal text-slate-500">· {NOMES_PAPEIS[p.papel]}{p.ativo ? "" : " · desativado"}</span></p>
                <p className="break-all text-xs text-slate-500">{p.email} · {p.ultimo_acesso ? `entrou ${quando(p.ultimo_acesso)}` : "nunca entrou"}</p>
              </li>
            ))}
          </ul>
          {(o.cnpj || o.email) && (
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">{o.cnpj ? `CNPJ ${o.cnpj}` : ""}{o.cnpj && o.email ? " · " : ""}{o.email ?? ""}</p>
          )}
        </Cartao>
        <Cartao>
          <CabecalhoPainel titulo="Pagamentos" icone="dinheiro" tom="verde" className="mb-0" />
          {o.pagamentos.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Nenhum pagamento registrado.</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-slate-100 text-sm">
              {o.pagamentos.map((g) => (
                <li key={g.id} className="py-2">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">{moeda(g.valor)}</span>
                    <span className="text-slate-600">{dataBR(g.pago_em)}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {forma[g.forma] ?? g.forma} · {g.meses} {g.meses === 1 ? "mês" : "meses"} · até {dataBR(g.validade_nova)}
                    {g.observacao ? ` · ${g.observacao}` : ""}
                  </p>
                  <div className="flex items-center gap-3">
                    <a href={`/recibo-assinatura/${g.id}`} target="_blank" className="text-xs font-semibold text-marca-700 hover:underline">Recibo</a>
                    <ExcluirPagamento oficina={o.id} pagamento={g.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
          {ligado && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cobranças Asaas</p>
              {cobrancas.length === 0 ? <p className="mt-1 text-sm text-slate-500">Nenhuma ainda.</p> : (
                <ul className="mt-2 flex flex-col gap-1 text-sm">
                  {cobrancas.map((c) => (
                    <li key={c.asaas_id} className="flex flex-wrap items-center justify-between gap-2">
                      <a href={c.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {moeda(c.valor)} · vence {dataBR(c.vencimento)}{c.pago_em ? ` · paga ${dataBR(c.pago_em)}` : ""}
                      </a>
                      <Etiqueta cor={STATUS_ASAAS[c.status]?.cor ?? "cinza"}>{STATUS_ASAAS[c.status]?.rotulo ?? c.status}</Etiqueta>
                    </li>
                  ))}
                </ul>
              )}
              {o.acesso === "liberada" && <GerarCobrancaAsaas oficina={o.id} />}
            </div>
          )}
        </Cartao>
        <Cartao>
          <CabecalhoPainel titulo="Histórico" icone="relogio" tom="grafite" className="mb-0" />
          <div className="mt-3"><FormNota oficina={o.id} /></div>
          <ul className="mt-4 flex flex-col gap-2 text-sm">
            {o.eventos.map((e, i) => (
              <li key={i} className={e.tipo === "nota" ? "rounded-lg bg-amber-50 p-2" : ""}>
                <p>{e.detalhe}</p>
                <p className="text-xs text-slate-500">{quando(e.em)}</p>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {o.acesso === "liberada" && (
          <Cartao>
            <CabecalhoPainel titulo="Suporte" icone="conversa" tom="ambar" className="mb-3" />
            <FormSuporte oficina={o.id} />
          </Cartao>
        )}
        <Cartao>
          <CabecalhoPainel titulo="Dados da oficina" icone="pasta" tom="grafite" className="mb-0" />
          <p className="mt-1 text-sm text-slate-600">Baixe tudo o que a oficina tem no AutoSyn (clientes, veículos, atendimentos, orçamentos, financeiro…) num arquivo. Fica registrado no histórico.</p>
          <a href={`/plataforma/oficinas/${o.id}/exportar`} className="botao-3d botao-3d-claro mt-3 inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold hover:bg-slate-100">
            Exportar dados (JSON)
          </a>
        </Cartao>
        <Cartao className="border-red-200">
          <details>
            <summary className="cursor-pointer font-bold text-red-700">Encerrar a oficina</summary>
            <p className="mt-2 text-sm text-slate-600">
              Apaga a oficina e todos os dados, fotos e logins da equipe. Use quando a oficina pedir a exclusão (LGPD) ou cancelar de vez.
              Exporte os dados antes se ela quiser uma cópia. Não dá para desfazer.
            </p>
            <div className="mt-3"><FormEncerrar oficina={o.id} nome={o.nome} /></div>
          </details>
        </Cartao>
      </div>
    </div>
  );
}
