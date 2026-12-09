"use client";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { COLUNAS_PATIO, destinosStatus } from "@/lib/os";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";
import { MudarStatus } from "@/components/os/status";
import { mudarStatus } from "@/app/(app)/atendimentos/os-actions";
import { avisar } from "@/components/toast";
import { IconeStatus } from "@/components/os/status-etiqueta";
import { rotuloBox, semCaixaAlta } from "@/lib/texto";
import { Icone } from "@/components/icone";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { usePreferenciaLocal } from "@/components/preferencia-local";

export type CartaoPatio = {
  id: string;
  numero: number;
  status: StatusAtendimento;
  placa: string;
  marca: string | null;
  veiculo: string;
  cliente: string;
  responsavel: string | null;
  box: string | null;
  previsao: string | null;
  atrasado: boolean;
  concluidas: number;
  total: number;
  rodando: boolean;
  naEtapa: { texto: string; parado: boolean } | null;
};

const CORES: Partial<Record<StatusAtendimento, string>> = {
  aguardando_aprovacao: "border-t-amber-400",
  aguardando_pecas: "border-t-violet-400",
  em_execucao: "border-t-marca-500",
  controle_qualidade: "border-t-sky-500",
  pronto: "border-t-green-500",
};

export function QuadroPatio({ cartoes, editor }: { cartoes: CartaoPatio[]; editor: boolean }) {
  const router = useRouter();
  const [, iniciar] = useTransition();
  const [otimista, mover] = useOptimistic(cartoes, (atual, m: { id: string; status: StatusAtendimento }) =>
    atual.map((c) => (c.id === m.id ? { ...c, status: m.status } : c)));
  const [arrastando, setArrastando] = useState<CartaoPatio | null>(null);
  const [alvo, setAlvo] = useState<StatusAtendimento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [modo, setModo] = usePreferenciaLocal("follow-patio-modo", "detalhado");
  const [dicaVista, setDicaVista] = usePreferenciaLocal("follow-patio-dica", "");
  const compacto = modo === "compacto";

  const podeSoltar = (status: StatusAtendimento) =>
    arrastando !== null && destinosStatus(arrastando.status, editor).includes(status);

  function soltar(status: StatusAtendimento) {
    const cartao = arrastando;
    setArrastando(null);
    setAlvo(null);
    if (!cartao || !podeSoltar(status)) return;
    setErro(null);
    iniciar(async () => {
      mover({ id: cartao.id, status });
      const r = await mudarStatus(cartao.id, status);
      if (r.erro) setErro(`Nº ${cartao.numero}: ${r.erro}`);
      else avisar(`${cartao.placa} movido para ${NOMES_STATUS[status]}.`);
      router.refresh();
    });
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {!dicaVista ? (
          <p className="flex items-center gap-2 text-sm text-slate-600">
            Arraste os cartões entre as etapas ou toque em “Mover”.
            <button type="button" onClick={() => setDicaVista("1")} className="rounded px-1.5 text-xs font-medium text-slate-500 underline hover:text-slate-800">Entendi</button>
          </p>
        ) : <span />}
        {/* Modo compacto: todas as etapas cabem na tela do computador. */}
        <div role="radiogroup" aria-label="Visualização do pátio" className="hidden rounded-lg border border-slate-300 bg-white p-0.5 text-sm md:flex">
          {(["detalhado", "compacto"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={modo === m}
              onClick={() => setModo(m)}
              className="rounded-md px-3 py-1 font-medium text-slate-600 aria-checked:bg-slate-800 aria-checked:text-slate-50"
            >
              {m === "detalhado" ? "Detalhado" : "Compacto"}
            </button>
          ))}
        </div>
      </div>
      {erro && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{erro}</p>}
      {/* No celular: atalhos para cada etapa (as colunas ficam lado a lado e rolam para o lado). */}
      <nav aria-label="Ir para a etapa" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 md:hidden">
        {COLUNAS_PATIO.map((status) => {
          const n = otimista.filter((c) => c.status === status).length;
          return (
            <button
              key={status}
              type="button"
              onClick={() => document.getElementById(`coluna-${status}`)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })}
              className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium ${n ? "border-slate-300 bg-white text-slate-800" : "border-slate-200 text-slate-400"}`}
            >
              {NOMES_STATUS[status]}
              <span className={`rounded-full px-1.5 text-xs font-semibold ${n ? "bg-slate-800 text-slate-50" : "bg-slate-100 text-slate-500"}`}>{n}</span>
            </button>
          );
        })}
      </nav>
      <div className={compacto
        ? "-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-7 md:overflow-visible md:px-0"
        : "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:-mx-8 md:snap-none md:px-8"}>
        {COLUNAS_PATIO.map((status) => {
          const lista = otimista.filter((c) => c.status === status);
          const destacada = alvo === status && podeSoltar(status);
          return (
            <section
              key={status}
              id={`coluna-${status}`}
              aria-label={NOMES_STATUS[status]}
              className={`flex w-[85vw] max-w-80 shrink-0 scroll-ml-4 snap-start flex-col rounded-xl border-t-4 bg-slate-100 ${compacto ? "sm:w-60 md:w-auto md:min-w-0 md:max-w-none" : "sm:w-72"} ${CORES[status] ?? "border-t-slate-300"} ${destacada ? "ring-2 ring-marca-500" : ""}`}
              onDragOver={(e) => { if (podeSoltar(status)) { e.preventDefault(); setAlvo(status); } }}
              onDragLeave={() => setAlvo((a) => (a === status ? null : a))}
              onDrop={(e) => { e.preventDefault(); soltar(status); }}
            >
              <h2 className={`flex items-center justify-between gap-1 py-2 text-sm font-semibold text-slate-700 ${compacto ? "px-2" : "px-3"}`}>
                <span className="flex min-w-0 items-center gap-1.5" title={NOMES_STATUS[status]}><IconeStatus status={status} className="h-4 w-4 shrink-0" /><span className="truncate">{NOMES_STATUS[status]}</span></span>
                <span className="rounded-full bg-white px-2 text-xs text-slate-600">{lista.length}</span>
              </h2>
              <ul className={`flex min-h-24 flex-col px-2 pb-2 ${compacto ? "gap-1.5" : "gap-2"}`}>
                {lista.map((c) => (
                  <li
                    key={c.id}
                    draggable={destinosStatus(c.status, editor).length > 0}
                    onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setArrastando(c); }}
                    onDragEnd={() => { setArrastando(null); setAlvo(null); }}
                    className={`rounded-lg border bg-white shadow-sm ${compacto ? "p-2" : "p-3"} ${c.atrasado ? "border-red-300" : "border-slate-200"} ${arrastando?.id === c.id ? "opacity-50" : ""}`}
                  >
                    <Link href={`/atendimentos/${c.id}`} className="block hover:text-marca-700">
                      <div className="flex items-center justify-between gap-2">
                        {!compacto && <LogoMarca marca={c.marca} tamanho="sm" />}
                        <span className={`mr-auto whitespace-nowrap rounded border-2 border-slate-800 px-1.5 font-mono text-xs font-bold ${compacto ? "tracking-normal" : "tracking-wider"}`}>{c.placa}</span>
                        {!compacto && <span className="text-xs font-semibold text-slate-500">#{c.numero}</span>}
                      </div>
                      <p className="mt-1.5 truncate text-sm font-medium">{semCaixaAlta(c.veiculo) || "Veículo"}</p>
                      {!compacto && <p className="truncate text-sm text-slate-500">{semCaixaAlta(c.cliente)}</p>}
                    </Link>
                    <div className={`mt-2 flex flex-wrap gap-x-2 gap-y-1 text-slate-600 ${compacto ? "text-xs" : "text-[13px]"}`}>
                      {!compacto && c.responsavel && <span className="inline-flex items-center gap-1"><Icone nome="chave" className="h-3.5 w-3.5" />{c.responsavel}</span>}
                      {!compacto && c.box && <span>{rotuloBox(c.box)}</span>}
                      {c.rodando && <span className="font-semibold text-marca-700">● {compacto ? "rodando" : "em andamento"}</span>}
                      {c.naEtapa && (
                        <span
                          title="Tempo nesta etapa"
                          className={`inline-flex items-center gap-1 ${c.naEtapa.parado ? "rounded bg-amber-100 px-1 font-semibold text-amber-800" : ""}`}
                        >
                          <Icone nome="relogio" className="h-3.5 w-3.5" />{c.naEtapa.texto}{c.naEtapa.parado && " · parado"}
                        </span>
                      )}
                      {c.previsao && (!compacto || c.atrasado) && (
                        <span className={c.atrasado ? "font-semibold text-red-700" : ""}>
                          {c.atrasado ? "Atrasado · " : "Prev. "}{c.previsao}
                        </span>
                      )}
                    </div>
                    {!compacto && c.total > 0 && (
                      <div className="mt-2">
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full bg-green-500" style={{ width: `${Math.round((c.concluidas / c.total) * 100)}%` }} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">{c.concluidas}/{c.total} tarefas</p>
                      </div>
                    )}
                    <div className="mt-1.5 border-t border-slate-100 pt-1">
                      <MudarStatus atendimentoId={c.id} status={c.status} editor={editor} compacto />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
