import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { ESTADOS, faixaSaude, mensagemCobranca, prazoTexto, ultimoAcessoTexto } from "@/lib/licenca";
import { linkWhatsApp } from "@/lib/validacao";
import { chavePublicaPush, pushConfigurado } from "@/lib/push";
import { AvisosAparelho } from "@/components/avisos-aparelho";
import { Alerta, Cartao, Etiqueta, CabecalhoPainel } from "@/components/ui";
import { ChavesPush } from "./chaves-push";
import type { Config, OficinaLista, Resumo } from "./tipos";

export const metadata: Metadata = { title: "Plataforma · visão geral" };

const ATENCAO = ["bloqueada", "somente_leitura", "carencia", "vencendo"];

function Numero({ rotulo, valor, detalhe, href }: { rotulo: string; valor: string | number; detalhe?: string; href?: string }) {
  const corpo = (
    <Cartao className="h-full !p-4">
      <p className="text-sm text-slate-600">{rotulo}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </Cartao>
  );
  return href ? <Link href={href} className="block rounded-xl hover:ring-2 hover:ring-marca-200">{corpo}</Link> : corpo;
}

export default async function VisaoGeral() {
  const { supabase } = await obterSessao();
  const [{ data: r, error }, { data: lista }, { data: cfg }] = await Promise.all([
    supabase.rpc("plataforma_resumo"),
    supabase.rpc("plataforma_oficinas"),
    supabase.rpc("plataforma_ler_config"),
  ]);
  const pix = (cfg as Config | null)?.chave_pix;
  const resumo = (r ?? {}) as Resumo;
  const oficinas = (lista ?? []) as OficinaLista[];
  const atencao = oficinas
    .filter((o) => o.acesso === "liberada" && ATENCAO.includes(o.licenca_estado))
    .sort((a, b) => ATENCAO.indexOf(a.licenca_estado) - ATENCAO.indexOf(b.licenca_estado) || (a.dias ?? 0) - (b.dias ?? 0));
  // Pagantes (ou em teste) que pararam de usar: risco de cancelar.
  const esfriando = oficinas
    .filter((o) => o.acesso === "liberada" && !o.bloqueada && o.saude && o.saude.nota < 40 && !ATENCAO.includes(o.licenca_estado))
    .sort((a, b) => (a.saude?.nota ?? 0) - (b.saude?.nota ?? 0))
    .slice(0, 8);
  const problemas = resumo.carencia + resumo.somente_leitura + resumo.bloqueadas;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Visão geral</h1>
        <p className="mt-1 text-sm text-slate-600">Assinaturas das oficinas, vencimentos e recebimentos.</p>
      </div>
      {error && <Alerta>{error.message}</Alerta>}
      {resumo.pedidos > 0 && (
        <Alerta tipo="info">
          {resumo.pedidos === 1 ? "1 oficina pediu acesso" : `${resumo.pedidos} oficinas pediram acesso`}.{" "}
          <Link href="/plataforma/pedidos" className="font-semibold underline">Ver pedidos</Link>
        </Alerta>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo="Oficinas usando" valor={resumo.liberadas ?? 0} detalhe={`${resumo.em_dia ?? 0} em dia · ${resumo.em_teste ?? 0} em teste`} href="/plataforma/oficinas" />
        <Numero rotulo="A cobrar" valor={resumo.cobrar ?? 0} detalhe={`${resumo.vencendo ?? 0} vencendo nos próximos ${resumo.avisar_dias ?? 7} dias`} href="/plataforma/cobrancas" />
        <Numero rotulo="Vencidas ou bloqueadas" valor={problemas || 0}
          detalhe={`${resumo.carencia ?? 0} em carência · ${resumo.somente_leitura ?? 0} só consulta · ${resumo.bloqueadas ?? 0} bloqueadas`}
          href="/plataforma/oficinas?filtro=vencidas" />
        <Numero rotulo="Receita mensal (MRR)" valor={moeda(resumo.receita_mensal)} detalhe="com preços especiais e descontos" href="/plataforma/financeiro" />
        <Numero rotulo="Recebido neste mês" valor={moeda(resumo.recebido_mes)} detalhe={`mês passado: ${moeda(resumo.recebido_mes_anterior)}`} />
      </section>

      <section>
        <CabecalhoPainel titulo="Precisam de atenção" icone="alerta" tom="ambar" className="mb-0" />
        {atencao.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">Nenhuma oficina vencendo, vencida ou bloqueada. 👍</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {atencao.map((o) => {
              const zap = linkWhatsApp(o.telefone);
              const msg = mensagemCobranca({
                nome: o.nome, responsavel: o.responsavel_nome, estado: o.licenca_estado, ate: o.licenca_ate, em_teste: o.em_teste,
                valor: o.valor_ciclo, meses: o.ciclo_meses, pix,
              });
              return (
                <li key={o.oficina_id}>
                  <Cartao className="!p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <Link href={`/plataforma/oficinas/${o.oficina_id}`} className="font-semibold hover:underline">{o.nome}</Link>
                        <p className="text-sm text-slate-600">
                          {o.plano ?? "Sem plano"}{o.em_teste ? " · teste" : ""} · {o.bloqueada ? "bloqueada manualmente" : prazoTexto(o.dias)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Etiqueta cor={ESTADOS[o.licenca_estado].cor}>{ESTADOS[o.licenca_estado].rotulo}</Etiqueta>
                        {zap && !o.bloqueada && (
                          <a href={`${zap}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
                            className="botao-3d botao-3d-claro flex min-h-10 items-center rounded-lg border border-green-300 px-3 text-sm font-semibold text-green-800 hover:bg-green-50">
                            Cobrar no WhatsApp
                          </a>
                        )}
                        <Link href={`/plataforma/oficinas/${o.oficina_id}`} className="flex min-h-10 items-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-3 text-sm font-semibold text-white hover:bg-marca-700">
                          Abrir
                        </Link>
                      </div>
                    </div>
                  </Cartao>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {esfriando.length > 0 && (
        <section>
          <CabecalhoPainel titulo="Esfriando" icone="relogio" tom="grafite" className="mb-0" />
          <p className="text-sm text-slate-600">Oficinas usando pouco o app. Um contato agora evita o cancelamento.</p>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {esfriando.map((o) => {
              const fx = faixaSaude(o.saude?.nota);
              return (
                <li key={o.oficina_id}>
                  <Link href={`/plataforma/oficinas/${o.oficina_id}`} className="flex items-center justify-between gap-3 painel p-4 hover:border-marca-300">
                    <div className="min-w-0">
                      <p className="font-semibold">{o.nome}</p>
                      <p className="text-sm text-slate-600">{ultimoAcessoTexto(o.saude?.dias_sem_acesso)} · {o.saude?.atendimentos_7d ?? 0} atend. na semana</p>
                    </div>
                    <Etiqueta cor={fx.cor}>{o.saude?.nota} · {fx.rotulo}</Etiqueta>
                  </Link>
                </li>
              );
            })}
          </ul>
          <Link href="/plataforma/uso" className="mt-2 inline-block text-sm font-semibold text-marca-700 hover:underline">Ver o uso de todas →</Link>
        </section>
      )}

      <section className="max-w-xl">
        <CabecalhoPainel titulo="Notificações neste aparelho" icone="celular" tom="marca" className="mb-2" />
        {pushConfigurado() ? <AvisosAparelho chavePublica={chavePublicaPush()} /> : <ChavesPush />}
        <p className="mt-2 text-xs text-slate-500">Você é avisado quando uma oficina pede acesso ou quando uma licença vence.</p>
      </section>
    </div>
  );
}
