"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NOMES_STATUS } from "@/lib/tipos";
import {
  filtrarCarros, mesmoFiltro, porEtapa, ROTULO_MOTIVO, tituloFiltro,
  type Atencao, type CarroPainel, type Filtro,
} from "@/lib/painel";
import { Alerta, CabecalhoPainel, Cartao, Etiqueta, Placa } from "@/components/ui";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { receberPeca } from "./atendimentos/os-actions";
import { avisar } from "@/components/toast";
import { Icone, type NomeIcone } from "@/components/icone";

type Numero = { rotulo: string; valor: string | number; filtro?: Filtro; href?: string; alerta?: boolean };

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Cor de cada etapa na barra do pátio: do recebido (frio) ao pronto (verde). */
const COR_ETAPA: Record<string, string> = {
  recebido: "#94a3b8",
  em_diagnostico: "#38bdf8",
  aguardando_aprovacao: "#fbbf24",
  aguardando_pecas: "#a78bfa",
  em_execucao: "#3b82f6",
  controle_qualidade: "#22d3ee",
  pronto: "#4ade80",
};

/**
 * Topo do painel: saudação, números do pátio (abrem a lista logo abaixo)
 * e a barra com a quantidade de carros em cada etapa.
 */
export function PainelPatio({ carros, numeros, titulo, data }: { carros: CarroPainel[]; numeros: Numero[]; titulo: string; data: string }) {
  const [filtro, setFiltro] = useState<Filtro | null>(null);
  const alternar = (f: Filtro) => setFiltro((atual) => (mesmoFiltro(atual, f) ? null : f));
  const lista = filtro ? filtrarCarros(carros, filtro) : [];
  const etapas = porEtapa(carros);
  const total = etapas.reduce((s, e) => s + e.quantidade, 0);

  return (
    <>
      <section aria-labelledby="painel-titulo" className="cockpit mb-6 rounded-2xl p-5 sm:p-7">
        <p className="flex items-center gap-2 text-sm text-sky-100/75">
          <span aria-hidden className="ao-vivo" />
          <span>Ao vivo · {data}</span>
        </p>
        <h1 id="painel-titulo" className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">{titulo}</h1>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
          {numeros.map((n) => {
            const conteudo = (
              <>
                <span className="block text-[0.8125rem] leading-tight text-sky-100/75">{n.rotulo}</span>
                <span className="cockpit-numero mt-2 block text-3xl font-semibold tabular-nums tracking-tight text-white">{n.valor}</span>
              </>
            );
            const classe = "cockpit-placa flex flex-col justify-between rounded-xl px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300";
            return n.filtro ? (
              <button
                key={n.rotulo} type="button" aria-pressed={mesmoFiltro(filtro, n.filtro)} aria-controls="lista-painel"
                data-alerta={n.alerta || undefined} className={classe} onClick={() => alternar(n.filtro!)}
              >
                {conteudo}
              </button>
            ) : (
              <Link key={n.rotulo} href={n.href ?? "/"} className={classe}>{conteudo}</Link>
            );
          })}
        </div>

        <div className="mt-6">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <h2 className="font-medium text-white">Pátio por etapa</h2>
            <span className="text-sky-100/75">{total} {total === 1 ? "carro" : "carros"}</span>
          </div>
          <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
            {etapas.filter((e) => e.quantidade > 0).map((e, i) => (
              <span
                key={e.status}
                className="cockpit-segmento h-full first:rounded-l-full last:rounded-r-full"
                style={{ flexGrow: e.quantidade, background: COR_ETAPA[e.status], boxShadow: `0 0 10px ${COR_ETAPA[e.status]}`, animationDelay: `${i * 60}ms` }}
              />
            ))}
          </div>
          <ul className="-mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {etapas.map((e) => {
              const f: Filtro = { tipo: "status", status: e.status };
              const ativo = mesmoFiltro(filtro, f);
              return (
                <li key={e.status}>
                  <button
                    type="button" aria-pressed={ativo} aria-controls="lista-painel" onClick={() => alternar(f)}
                    className={cx(
                      "inline-flex min-h-9 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300",
                      ativo ? "border-sky-300/80 bg-sky-400/20 text-white" : "border-white/10 bg-white/5 text-sky-50/85 hover:bg-white/10",
                      e.quantidade === 0 && !ativo && "opacity-60",
                    )}
                  >
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: COR_ETAPA[e.status] }} />
                    {e.rotulo}
                    <span className="font-semibold tabular-nums text-white">{e.quantidade}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <div id="lista-painel" aria-live="polite">
        {filtro && (
          <Cartao className="mb-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">{tituloFiltro(filtro)} <span className="text-slate-500">({lista.length})</span></h2>
              <button type="button" className="rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100" onClick={() => setFiltro(null)}>Fechar</button>
            </div>
            {lista.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">Nenhum veículo aqui agora.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {lista.map((c) => (
                  <li key={c.id}>
                    <Link href={`/atendimentos/${c.id}`} className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-3 hover:bg-slate-50">
                      <LogoMarca marca={c.marca} tamanho="sm" />
                      <Placa valor={c.placa} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{c.veiculo || "Veículo"} · {c.cliente}</span>
                        <span className="block text-xs text-slate-500">
                          nº {c.numero} · {NOMES_STATUS[c.status]}{c.previsao && ` · previsão ${c.previsao}`}
                        </span>
                      </span>
                      {c.atrasado && <Etiqueta cor="vermelho">Atrasado</Etiqueta>}
                      <span aria-hidden className="text-slate-400">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        )}
      </div>

    </>
  );
}

const COR_MOTIVO: Record<Atencao["motivo"], "vermelho" | "laranja" | "verde" | "cinza"> = {
  atrasado: "vermelho", orcamento: "laranja", pronto: "verde", pecas: "cinza", sem_responsavel: "cinza",
};

/** Pendência da oficina (conta, estoque, pós-venda…) mostrada no topo do bloco "Agora". */
export type Pendencia = { chave: string; icone: NomeIcone; texto: string; href: string; acao: string; tom: "vermelho" | "ambar" | "verde" };

const TOM_PENDENCIA: Record<Pendencia["tom"], { chip: string; fundo: string }> = {
  vermelho: { chip: "chip-vermelho", fundo: "border-red-200 bg-red-50 hover:bg-red-100" },
  ambar: { chip: "chip-ambar", fundo: "border-amber-200 bg-amber-50 hover:bg-amber-100" },
  verde: { chip: "chip-verde", fundo: "border-green-200 bg-green-50 hover:bg-green-100" },
};

const LIMITE = 4;

/** Bloco "Agora": o que precisa de ação, com atalhos de 1 toque. Fica no topo do painel. */
export function PrecisaAtencao({ itens, pendencias = [], className, id }: { itens: Atencao[]; pendencias?: Pendencia[]; className?: string; id?: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const visiveis = todos ? itens : itens.slice(0, LIMITE);

  function receber(tarefaId: string) {
    setErro(null);
    setOcupado(tarefaId);
    iniciar(async () => {
      const r = await receberPeca(tarefaId);
      if (r.erro) setErro(r.erro);
      else avisar("Peça marcada como recebida.");
      setOcupado(null);
      router.refresh();
    });
  }

  return (
    <Cartao id={id} className={cx("scroll-mt-20", className)}>
      <CabecalhoPainel titulo="Agora" icone="raio" tom={itens.length + pendencias.length > 0 ? "ambar" : "verde"}
        contagem={itens.length + pendencias.length} descricao="O que precisa de ação, com atalho de 1 toque." />
      {erro && <div className="mb-3"><Alerta>{erro}</Alerta></div>}
      {pendencias.length > 0 && (
        <ul className={cx("flex flex-col gap-2", itens.length > 0 && "mb-4")}>
          {pendencias.map((p) => (
            <li key={p.chave}>
              <Link href={p.href} className={cx("group flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors", TOM_PENDENCIA[p.tom].fundo)}>
                <span aria-hidden className={cx("chip-painel h-8 w-8 rounded-lg", TOM_PENDENCIA[p.tom].chip)}>
                  <Icone nome={p.icone} />
                </span>
                <span className="min-w-0 flex-1 font-medium text-slate-800">{p.texto}</span>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-sm transition-transform group-hover:translate-x-0.5">
                  {p.acao} <Icone nome="seta" className="h-3.5 w-3.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {itens.length === 0 ? (
        pendencias.length === 0 && (
          <p className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-3 py-3 text-sm text-green-800">
            <Icone nome="check" className="h-4 w-4 shrink-0" />Tudo em dia: nenhum carro atrasado, orçamento parado ou peça esperando.
          </p>
        )
      ) : (
        <ul className="flex flex-col gap-1">
          {visiveis.map((i) => {
            const acoes = (i.pecas?.length ?? 0) > 0 || !!i.whatsapp;
            return (
              <li key={i.chave}>
                <Link href={`/atendimentos/${i.atendimentoId}`} className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-slate-50">
                  <LogoMarca marca={i.marca} tamanho="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <Etiqueta cor={COR_MOTIVO[i.motivo]}>{ROTULO_MOTIVO[i.motivo]}</Etiqueta>
                      <span className="shrink-0 text-sm font-semibold">{i.placa}</span>
                      <span className="truncate text-sm text-slate-600">{i.veiculo} · {i.cliente}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">nº {i.numero} · {i.texto}</span>
                  </span>
                  <Icone nome="seta" className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500" />
                </Link>
                {acoes && (
                  <div className="mb-2 ml-12 flex flex-wrap gap-2">
                    {i.pecas?.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={pendente}
                        onClick={() => receber(p.id)}
                        className="botao-3d botao-3d-claro inline-flex min-h-9 items-center rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
                      >
                        {ocupado === p.id ? "Salvando…" : `✓ Recebi: ${p.descricao}`}
                      </button>
                    ))}
                    {i.whatsapp && (
                      <a href={i.whatsapp} target="_blank" rel="noopener noreferrer" className="botao-3d botao-3d-claro inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 text-sm font-medium text-green-800 hover:bg-green-100">
                        <Icone nome="conversa" /> Chamar no WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {itens.length > LIMITE && (
        <button type="button" className="mt-3 min-h-10 w-full rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50" onClick={() => setTodos((v) => !v)}>
          {todos ? "Mostrar menos" : `Ver todos (${itens.length})`}
        </button>
      )}
    </Cartao>
  );
}
