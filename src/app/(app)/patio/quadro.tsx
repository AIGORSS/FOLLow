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
import { moeda } from "@/lib/orcamento";

export type CartaoPatio = {
  id: string;
  numero: number;
  status: StatusAtendimento;
  placa: string;
  marca: string | null;
  veiculo: string;
  /** Só o modelo (a marca já aparece no logo). */
  modelo: string;
  /** Motorização · ano. */
  detalhe: string;
  cliente: string;
  whatsapp: string | null;
  relato: string | null;
  /** Orçamento mais recente (só para quem vê valores). */
  /** diasSemResposta: orçamento enviado há N dias sem resposta (a partir de 3, o cartão avisa). */
  orcamento: { status: string; valor: number; diasSemResposta?: number | null } | null;
  mecanicoId: string | null;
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

const ORCAMENTO: Record<string, { rotulo: string; cor: string }> = {
  rascunho: { rotulo: "Orçamento: rascunho", cor: "bg-slate-100 text-slate-700" },
  enviado: { rotulo: "Enviado", cor: "bg-amber-100 text-amber-800" },
  aprovado: { rotulo: "Aprovado", cor: "bg-green-100 text-green-800" },
  aprovado_parcial: { rotulo: "Aprovado em parte", cor: "bg-green-100 text-green-800" },
  recusado: { rotulo: "Recusado", cor: "bg-red-100 text-red-800" },
};

/** Orçamento enviado há 3 dias ou mais sem resposta: o cartão fica vermelho (cobrar o cliente). */
const DIAS_ORCAMENTO_PARADO = 3;
const orcamentoParado = (o: CartaoPatio["orcamento"]) => (o?.diasSemResposta ?? 0) >= DIAS_ORCAMENTO_PARADO;

type Filtro = "todos" | "atrasados" | "parados" | "andamento" | "sem_mecanico";
const FILTROS: { id: Filtro; rotulo: string; teste: (c: CartaoPatio) => boolean }[] = [
  { id: "todos", rotulo: "Todos", teste: () => true },
  { id: "atrasados", rotulo: "Atrasados", teste: (c) => c.atrasado },
  { id: "parados", rotulo: "Parados", teste: (c) => Boolean(c.naEtapa?.parado) },
  { id: "andamento", rotulo: "Em andamento agora", teste: (c) => c.rodando },
  { id: "sem_mecanico", rotulo: "Sem mecânico", teste: (c) => !c.mecanicoId },
];

const normal = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function QuadroPatio({ cartoes, editor, eu, mecanicos }: {
  cartoes: CartaoPatio[]; editor: boolean; eu: string; mecanicos: { id: string; nome: string }[];
}) {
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
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [quem, setQuem] = useState("");
  const [busca, setBusca] = useState("");

  const termos = normal(busca).split(/\s+/).filter(Boolean);
  const passaBusca = (c: CartaoPatio) => {
    if (!termos.length) return true;
    const alvo = normal(`${c.placa} ${c.placa.replace("-", "")} ${c.veiculo} ${c.cliente} ${c.numero} ${c.detalhe}`);
    return termos.every((t) => alvo.includes(t));
  };
  const passaQuem = (c: CartaoPatio) => !quem || c.mecanicoId === quem;
  const base = otimista.filter((c) => passaBusca(c) && passaQuem(c));
  const testeFiltro = FILTROS.find((f) => f.id === filtro)!.teste;
  const visiveis = base.filter(testeFiltro);
  const filtrando = filtro !== "todos" || Boolean(quem) || termos.length > 0;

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
      {/* Barra de ferramentas: busca, filtros rápidos (com contagem), mecânico e modo de exibição. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">Buscar no pátio</span>
          <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Placa, cliente, modelo ou nº"
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-base sm:text-sm"
          />
        </label>
        <div role="radiogroup" aria-label="Filtrar" className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:w-full sm:flex-wrap sm:px-0 2xl:order-none 2xl:w-auto">
          {FILTROS.map((f) => {
            const n = base.filter(f.teste).length;
            const alerta = f.id === "atrasados" || f.id === "parados";
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={filtro === f.id}
                onClick={() => setFiltro(f.id)}
                disabled={f.id !== "todos" && n === 0}
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium disabled:opacity-40 aria-checked:border-slate-800 aria-checked:bg-slate-800 aria-checked:text-slate-50 ${alerta && n ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-300 bg-white text-slate-700"}`}
              >
                {f.rotulo}
                <span className="rounded-full bg-black/10 px-1.5 text-xs font-semibold">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          {mecanicos.length > 0 && (
            <select
              aria-label="Mecânico"
              value={quem}
              onChange={(e) => setQuem(e.target.value)}
              className="min-h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:flex-none"
            >
              <option value="">Todos os mecânicos</option>
              {mecanicos.map((m) => <option key={m.id} value={m.id}>{m.id === eu ? `${m.nome} (eu)` : m.nome}</option>)}
            </select>
          )}
          {/* Modo compacto: mais carros por coluna. */}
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
      </div>
      {!dicaVista && (
        <p className="mb-3 hidden items-center gap-2 text-sm text-slate-600 md:flex">
          Arraste os cartões entre as etapas ou toque em “Mover”.
          <button type="button" onClick={() => setDicaVista("1")} className="rounded px-1.5 text-xs font-medium text-slate-500 underline hover:text-slate-800">Entendi</button>
        </p>
      )}
      {filtrando && (
        <p className="mb-3 text-sm text-slate-600">
          Mostrando {visiveis.length} de {otimista.length}.{" "}
          <button type="button" onClick={() => { setFiltro("todos"); setQuem(""); setBusca(""); }} className="font-semibold text-marca-700 underline">Limpar filtros</button>
        </p>
      )}
      {erro && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{erro}</p>}
      {/* No celular: atalhos para cada etapa (as colunas ficam lado a lado e rolam para o lado). */}
      <nav aria-label="Ir para a etapa" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 md:hidden">
        {COLUNAS_PATIO.map((status) => {
          const n = visiveis.filter((c) => c.status === status).length;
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
      {/* No computador as colunas dividem a largura toda e cada uma rola por dentro. */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:h-[calc(100dvh-14rem)] md:min-h-[30rem] md:snap-none md:px-0 md:pb-2">
        {COLUNAS_PATIO.map((status) => {
          const lista = visiveis.filter((c) => c.status === status);
          const destacada = alvo === status && podeSoltar(status);
          const soma = editor ? lista.reduce((t, c) => t + (c.orcamento?.valor ?? 0), 0) : 0;
          return (
            <section
              key={status}
              id={`coluna-${status}`}
              aria-label={NOMES_STATUS[status]}
              className={`flex w-[85vw] max-w-80 shrink-0 scroll-ml-4 snap-start flex-col rounded-xl border-t-4 bg-slate-100 sm:w-72 md:w-auto md:max-w-none md:flex-1 ${compacto ? "md:min-w-40" : "md:min-w-52"} ${CORES[status] ?? "border-t-slate-300"} ${destacada ? "ring-2 ring-marca-500" : ""}`}
              onDragOver={(e) => { if (podeSoltar(status)) { e.preventDefault(); setAlvo(status); } }}
              onDragLeave={() => setAlvo((a) => (a === status ? null : a))}
              onDrop={(e) => { e.preventDefault(); soltar(status); }}
            >
              <h2 className="px-3 py-2 text-sm font-semibold text-slate-700">
                <span className="flex items-center justify-between gap-1">
                  <span className="flex min-w-0 items-center gap-1.5" title={NOMES_STATUS[status]}><IconeStatus status={status} className="h-4 w-4 shrink-0" /><span className="truncate">{NOMES_STATUS[status]}</span></span>
                  <span className="rounded-full bg-white px-2 text-xs text-slate-600">{lista.length}</span>
                </span>
                {soma > 0 && <span className="mt-0.5 block text-xs font-medium text-slate-500">{moeda(soma)} em orçamentos</span>}
              </h2>
              <ul className={`flex min-h-24 flex-1 flex-col overflow-y-auto px-2 pb-2 ${compacto ? "gap-1.5" : "gap-2"}`}>
                {lista.length === 0 && (
                  <li className="rounded-lg border-2 border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400">
                    {arrastando && podeSoltar(status) ? "Solte aqui" : "Nenhum carro"}
                  </li>
                )}
                {lista.map((c) => (
                  <li
                    key={c.id}
                    draggable={destinosStatus(c.status, editor).length > 0}
                    onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setArrastando(c); }}
                    onDragEnd={() => { setArrastando(null); setAlvo(null); }}
                    className={`shrink-0 rounded-lg border bg-white shadow-sm ${compacto ? "p-2" : "p-3"} ${c.atrasado ? "border-red-300" : "border-slate-200"} ${arrastando?.id === c.id ? "opacity-50" : ""}`}
                  >
                    <Link href={`/atendimentos/${c.id}`} className="block hover:text-marca-700">
                      <div className="flex items-center justify-between gap-2">
                        {!compacto && <LogoMarca marca={c.marca} tamanho="sm" />}
                        <span className={`mr-auto whitespace-nowrap rounded border-2 border-slate-800 px-1.5 font-mono text-xs font-bold ${compacto ? "tracking-normal" : "tracking-wider"}`}>{c.placa}</span>
                        <span className="text-xs font-semibold text-slate-500">#{c.numero}</span>
                      </div>
                      <p className="mt-1.5 truncate text-sm font-medium">
                        {semCaixaAlta(compacto ? c.veiculo : c.modelo || c.veiculo) || "Veículo"}
                        {!compacto && c.detalhe && <span className="font-normal text-slate-500"> · {c.detalhe}</span>}
                      </p>
                      <p className="truncate text-sm text-slate-500">{semCaixaAlta(c.cliente)}</p>
                    </Link>
                    {!compacto && c.relato && (
                      <p className="mt-1 line-clamp-2 text-xs italic text-slate-500" title={c.relato}>“{c.relato}”</p>
                    )}
                    <div className={`mt-2 flex flex-wrap gap-x-2 gap-y-1 text-slate-600 ${compacto ? "text-xs" : "text-[13px]"}`}>
                      {c.responsavel
                        ? !compacto && <span className="inline-flex items-center gap-1"><Icone nome="chave" className="h-3.5 w-3.5" />{c.responsavel}</span>
                        : !compacto && <span className="text-slate-400">Sem mecânico</span>}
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
                    {editor && c.orcamento && ORCAMENTO[c.orcamento.status] && (
                      <p className={`mt-2 flex items-center justify-between gap-2 rounded px-2 py-1 text-xs font-semibold ${orcamentoParado(c.orcamento) ? "bg-red-100 text-red-800" : ORCAMENTO[c.orcamento.status].cor}`}>
                        <span className="truncate">
                          {orcamentoParado(c.orcamento) ? `Sem resposta há ${c.orcamento.diasSemResposta} dias` : ORCAMENTO[c.orcamento.status].rotulo}
                        </span>
                        {c.orcamento.valor > 0 && <span className="whitespace-nowrap">{moeda(c.orcamento.valor)}</span>}
                      </p>
                    )}
                    {!compacto && c.total > 0 && (
                      <div className="mt-2">
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full bg-green-500" style={{ width: `${Math.round((c.concluidas / c.total) * 100)}%` }} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">{c.concluidas}/{c.total} tarefas</p>
                      </div>
                    )}
                    {/* Ações rápidas: falar com o cliente, orçamento e check-list sem abrir o atendimento. */}
                    <div className="mt-1.5 flex items-start gap-0.5 border-t border-slate-100 pt-1">
                      {!compacto && (
                        <>
                          {c.whatsapp && (
                            <a href={c.whatsapp} target="_blank" rel="noopener noreferrer" title="WhatsApp do cliente" aria-label={`WhatsApp de ${c.cliente}`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-green-700 hover:bg-green-50">
                              <Icone nome="conversa" className="h-4 w-4" />
                            </a>
                          )}
                          {editor && (
                            <Link href={`/atendimentos/${c.id}?aba=orcamento`} title="Orçamento" aria-label={`Orçamento do nº ${c.numero}`}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100">
                              <Icone nome="dinheiro" className="h-4 w-4" />
                            </Link>
                          )}
                          <Link href={`/atendimentos/${c.id}/checklist`} title="Check-list" aria-label={`Check-list do nº ${c.numero}`}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100">
                            <Icone nome="check" className="h-4 w-4" />
                          </Link>
                        </>
                      )}
                      <div className="min-w-0 flex-1">
                        <MudarStatus atendimentoId={c.id} status={c.status} editor={editor} compacto />
                      </div>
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
