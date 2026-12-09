"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NOMES_STATUS } from "@/lib/tipos";
import {
  filtrarCarros, mesmoFiltro, porEtapa, ROTULO_MOTIVO, tituloFiltro,
  type Atencao, type CarroPainel, type Filtro,
} from "@/lib/painel";
import { Alerta, Cartao, Etiqueta, Placa } from "@/components/ui";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { receberPeca } from "./atendimentos/os-actions";
import { avisar } from "@/components/toast";
import { Icone, type NomeIcone } from "@/components/icone";

type Numero = { rotulo: string; valor: string | number; filtro?: Filtro; href?: string; alerta?: boolean };

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Números do pátio que abrem a lista de carros logo abaixo, e quantidade por etapa. */
export function PainelPatio({ carros, numeros }: { carros: CarroPainel[]; numeros: Numero[] }) {
  const [filtro, setFiltro] = useState<Filtro | null>(null);
  const alternar = (f: Filtro) => setFiltro((atual) => (mesmoFiltro(atual, f) ? null : f));
  const lista = filtro ? filtrarCarros(carros, filtro) : [];
  const etapas = porEtapa(carros);
  const maxEtapa = Math.max(1, ...etapas.map((e) => e.quantidade));

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {numeros.map((n) => {
          const classe = cx(
            "rounded-xl border bg-white p-4 text-left shadow-sm transition-colors hover:border-marca-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600",
            n.filtro && mesmoFiltro(filtro, n.filtro) ? "border-marca-600 ring-2 ring-marca-600" : n.alerta ? "border-red-300" : "border-slate-200",
          );
          const conteudo = (
            <>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{n.rotulo}</p>
              <p className={cx("mt-1 text-3xl font-bold tabular-nums", n.alerta && "text-red-700")}>{n.valor}</p>
              <p className="mt-0.5 text-xs text-slate-500">{n.filtro ? (mesmoFiltro(filtro, n.filtro) ? "Fechar lista" : "Ver lista") : "Abrir →"}</p>
            </>
          );
          return n.filtro ? (
            <button key={n.rotulo} type="button" aria-pressed={mesmoFiltro(filtro, n.filtro)} aria-controls="lista-painel" className={classe} onClick={() => alternar(n.filtro!)}>
              {conteudo}
            </button>
          ) : (
            <Link key={n.rotulo} href={n.href ?? "/"} className={classe}>{conteudo}</Link>
          );
        })}
      </div>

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

      <details className="group/etapas mb-6 rounded-xl border border-slate-200 bg-white shadow-sm">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 sm:px-6 [&::-webkit-details-marker]:hidden">
          <span className="font-semibold">Pátio por etapa <span className="font-normal text-slate-500">· {carros.length} {carros.length === 1 ? "carro" : "carros"}</span></span>
          <span className="text-sm text-slate-500"><span className="group-open/etapas:hidden">Mostrar ▾</span><span className="hidden group-open/etapas:inline">Esconder ▴</span></span>
        </summary>
        <ul className="flex flex-col gap-1 px-2 pb-4 sm:px-4">
          {etapas.map((e) => {
            const f: Filtro = { tipo: "status", status: e.status };
            const ativo = mesmoFiltro(filtro, f);
            return (
              <li key={e.status}>
                <button
                  type="button"
                  aria-pressed={ativo}
                  aria-controls="lista-painel"
                  onClick={() => alternar(f)}
                  className={cx("group grid w-full grid-cols-[9rem_1fr_2rem] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50 sm:grid-cols-[11rem_1fr_2rem]", ativo && "bg-marca-50")}
                >
                  <span className={cx("truncate", ativo && "font-semibold")}>{e.rotulo}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                    <span
                      className={cx("block h-full rounded-full transition-[width]", ativo ? "bg-marca-600" : "bg-slate-400 group-hover:bg-slate-500")}
                      style={{ width: e.quantidade ? `max(6px, ${(e.quantidade / maxEtapa) * 100}%)` : 0 }}
                    />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{e.quantidade}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </details>
    </>
  );
}

const COR_MOTIVO: Record<Atencao["motivo"], "vermelho" | "laranja" | "verde" | "cinza"> = {
  atrasado: "vermelho", orcamento: "laranja", pronto: "verde", pecas: "cinza", sem_responsavel: "cinza",
};

/** Pendência da oficina (conta, estoque, pós-venda…) mostrada no topo do bloco "Agora". */
export type Pendencia = { chave: string; icone: NomeIcone; texto: string; href: string; acao: string; tom: "vermelho" | "ambar" | "verde" };

const TOM_PENDENCIA: Record<Pendencia["tom"], string> = {
  vermelho: "bg-red-100 text-red-700",
  ambar: "bg-amber-100 text-amber-800",
  verde: "bg-green-100 text-green-700",
};

const LIMITE = 4;

/** Bloco "Agora": o que precisa de ação, com atalhos de 1 toque. Fica no topo do painel. */
export function PrecisaAtencao({ itens, pendencias = [], className }: { itens: Atencao[]; pendencias?: Pendencia[]; className?: string }) {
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
    <Cartao className={className}>
      <h2 className="mb-3 font-semibold">Agora{itens.length + pendencias.length > 0 && <span className="text-slate-500"> ({itens.length + pendencias.length})</span>}</h2>
      {erro && <div className="mb-3"><Alerta>{erro}</Alerta></div>}
      {pendencias.length > 0 && (
        <ul className={cx("flex flex-col", itens.length > 0 && "mb-3")}>
          {pendencias.map((p) => (
            <li key={p.chave}>
              <Link href={p.href} className="-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
                <span aria-hidden className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", TOM_PENDENCIA[p.tom])}>
                  <Icone nome={p.icone} />
                </span>
                <span className="min-w-0 flex-1">{p.texto}</span>
                <span className="shrink-0 font-medium text-marca-700">{p.acao} <span aria-hidden>→</span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {itens.length === 0 ? (
        pendencias.length === 0 && <p className="text-sm text-slate-500">Tudo em dia: nenhum carro atrasado, orçamento parado ou peça esperando.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-slate-100 border-t border-slate-100">
          {visiveis.map((i) => {
            const acoes = (i.pecas?.length ?? 0) > 0 || !!i.whatsapp;
            return (
              <li key={i.chave} className="py-1">
                <Link href={`/atendimentos/${i.atendimentoId}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                  <LogoMarca marca={i.marca} tamanho="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <Etiqueta cor={COR_MOTIVO[i.motivo]}>{ROTULO_MOTIVO[i.motivo]}</Etiqueta>
                      <span className="shrink-0 text-sm font-semibold">{i.placa}</span>
                      <span className="truncate text-sm text-slate-600">{i.veiculo} · {i.cliente}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">nº {i.numero} · {i.texto}</span>
                  </span>
                  <span aria-hidden className="text-slate-400">›</span>
                </Link>
                {acoes && (
                  <div className="mb-1 flex flex-wrap gap-2">
                    {i.pecas?.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={pendente}
                        onClick={() => receber(p.id)}
                        className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
                      >
                        {ocupado === p.id ? "Salvando…" : `✓ Recebi: ${p.descricao}`}
                      </button>
                    ))}
                    {i.whatsapp && (
                      <a href={i.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 text-sm font-medium text-green-800 hover:bg-green-100">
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
        <button type="button" className="mt-3 text-sm font-medium text-marca-700 hover:underline" onClick={() => setTodos((v) => !v)}>
          {todos ? "Mostrar menos" : `Ver todos (${itens.length})`}
        </button>
      )}
    </Cartao>
  );
}
