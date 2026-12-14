"use client";
import Link from "next/link";
import { useState } from "react";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";
import { semCaixaAlta, rotuloBox } from "@/lib/texto";
import { moeda } from "@/lib/orcamento";
import { Icone } from "@/components/icone";
import { ContatoRapido } from "@/components/contato";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { StatusEtiqueta } from "@/components/os/status-etiqueta";

export type LinhaAtendimento = {
  id: string;
  numero: number;
  status: StatusAtendimento;
  entrada: string;
  entradaIso: string;
  previsao: string | null;
  previsaoIso: string | null;
  atrasado: boolean;
  placa: string;
  marca: string | null;
  modelo: string;
  /** Motorização · ano. */
  detalhe: string;
  cliente: string;
  telefone: string | null;
  telefoneFormatado: string;
  relato: string | null;
  mecanicoId: string | null;
  mecanico: string | null;
  box: string | null;
  semChecklist: boolean;
  naEtapa: { texto: string; parado: boolean } | null;
  concluidas: number;
  total: number;
  rodando: boolean;
  /** Orçamento mais recente (só para quem vê valores). */
  orcamento: { status: string; valor: number } | null;
};

const ORCAMENTO: Record<string, { rotulo: string; cor: string }> = {
  rascunho: { rotulo: "Rascunho", cor: "bg-slate-100 text-slate-700" },
  enviado: { rotulo: "Enviado", cor: "bg-amber-100 text-amber-800" },
  aprovado: { rotulo: "Aprovado", cor: "bg-green-100 text-green-800" },
  aprovado_parcial: { rotulo: "Aprovado em parte", cor: "bg-green-100 text-green-800" },
  recusado: { rotulo: "Recusado", cor: "bg-red-100 text-red-800" },
};

type Filtro = "todos" | "atrasados" | "parados" | "sem_checklist" | "aprovacao" | "prontos" | "sem_mecanico";
const FILTROS: { id: Filtro; rotulo: string; alerta?: boolean; teste: (l: LinhaAtendimento) => boolean }[] = [
  { id: "todos", rotulo: "Todos", teste: () => true },
  { id: "atrasados", rotulo: "Atrasados", alerta: true, teste: (l) => l.atrasado },
  { id: "parados", rotulo: "Parados", alerta: true, teste: (l) => Boolean(l.naEtapa?.parado) },
  { id: "sem_checklist", rotulo: "Sem check-list", alerta: true, teste: (l) => l.semChecklist && !["entregue", "cancelado"].includes(l.status) },
  { id: "aprovacao", rotulo: "Aguardando aprovação", teste: (l) => l.status === "aguardando_aprovacao" },
  { id: "prontos", rotulo: "Prontos para retirada", teste: (l) => l.status === "pronto" },
  { id: "sem_mecanico", rotulo: "Sem mecânico", teste: (l) => !l.mecanicoId && !["entregue", "cancelado"].includes(l.status) },
];

type Ordem = "recentes" | "antigos" | "previsao" | "parados";
const ORDENS: Record<Ordem, { rotulo: string; comparar: (a: LinhaAtendimento, b: LinhaAtendimento) => number }> = {
  recentes: { rotulo: "Mais recentes", comparar: (a, b) => b.numero - a.numero },
  antigos: { rotulo: "Mais antigos", comparar: (a, b) => a.numero - b.numero },
  previsao: {
    rotulo: "Previsão de entrega",
    comparar: (a, b) => (a.previsaoIso ?? "9999").localeCompare(b.previsaoIso ?? "9999"),
  },
  parados: {
    rotulo: "Parados primeiro",
    comparar: (a, b) => Number(Boolean(b.naEtapa?.parado)) - Number(Boolean(a.naEtapa?.parado)) || Number(b.atrasado) - Number(a.atrasado) || a.numero - b.numero,
  },
};

const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ListaAtendimentos({ linhas, todos, editor, eu, mecanicos, filtroInicial }: {
  linhas: LinhaAtendimento[]; todos: boolean; editor: boolean; eu: string;
  mecanicos: { id: string; nome: string }[]; filtroInicial: Filtro;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const [etapa, setEtapa] = useState<StatusAtendimento | "">("");
  const [quem, setQuem] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("recentes");
  const [maisFiltros, setMaisFiltros] = useState(false);

  const termos = normal(busca).split(/\s+/).filter(Boolean);
  const base = linhas.filter((l) => {
    if (quem && l.mecanicoId !== quem) return false;
    if (etapa && l.status !== etapa) return false;
    if (!termos.length) return true;
    const alvo = normal(`${l.placa} ${l.placa.replace("-", "")} ${l.marca ?? ""} ${l.modelo} ${l.detalhe} ${l.cliente} ${l.telefone ?? ""} ${l.numero} ${l.relato ?? ""}`);
    return termos.every((t) => alvo.includes(t));
  });
  const visiveis = base.filter(FILTROS.find((f) => f.id === filtro)!.teste).sort(ORDENS[ordem].comparar);
  const filtrando = filtro !== "todos" || Boolean(etapa || quem) || termos.length > 0;
  const etapas = [...new Set(linhas.map((l) => l.status))];
  const limpar = () => { setFiltro("todos"); setEtapa(""); setQuem(""); setBusca(""); };
  const segmento = "rounded-md px-3 py-1 font-medium text-slate-600 aria-[current=page]:bg-slate-800 aria-[current=page]:text-slate-50";

  return (
    <div>
      {/* Barra: em aberto/todos, busca, filtros rápidos com contagem, etapa, mecânico e ordem. */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <nav aria-label="Quais atendimentos" className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm">
          <Link href="/atendimentos" aria-current={!todos ? "page" : undefined} className={segmento}>Em aberto</Link>
          <Link href="/atendimentos?todos=1" aria-current={todos ? "page" : undefined} className={segmento}>Todos</Link>
        </nav>
        {/* No celular, etapa/mecânico/ordem ficam atrás deste botão para a lista aparecer logo. */}
        <button
          type="button"
          aria-expanded={maisFiltros}
          onClick={() => setMaisFiltros((v) => !v)}
          className="botao-3d botao-3d-claro ml-auto min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 aria-expanded:bg-slate-800 aria-expanded:text-slate-50 sm:hidden"
        >
          Filtros{etapa || quem || ordem !== "recentes" ? " •" : ""}
        </button>
        <label className="relative block w-full sm:w-72">
          <span className="sr-only">Buscar atendimento</span>
          <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Placa, cliente, telefone, modelo ou nº"
            className="min-h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-base sm:text-sm"
          />
        </label>
        <div className={`w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto ${maisFiltros ? "grid" : "hidden"}`}>
          <select aria-label="Etapa" value={etapa} onChange={(e) => setEtapa(e.target.value as StatusAtendimento | "")}
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
            <option value="">Todas as etapas</option>
            {etapas.map((s) => <option key={s} value={s}>{NOMES_STATUS[s]}</option>)}
          </select>
          {mecanicos.length > 0 && (
            <select aria-label="Mecânico" value={quem} onChange={(e) => setQuem(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">Todos os mecânicos</option>
              {mecanicos.map((m) => <option key={m.id} value={m.id}>{m.id === eu ? `${m.nome} (eu)` : m.nome}</option>)}
            </select>
          )}
          <select aria-label="Ordenar" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}
            className="col-span-2 min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:col-span-1">
            {(Object.keys(ORDENS) as Ordem[]).map((o) => <option key={o} value={o}>{ORDENS[o].rotulo}</option>)}
          </select>
        </div>
        <div role="radiogroup" aria-label="Filtrar" className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:w-full sm:flex-wrap sm:px-0">
          {FILTROS.map((f) => {
            const n = base.filter(f.teste).length;
            return (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={filtro === f.id}
                onClick={() => setFiltro(f.id)}
                disabled={f.id !== "todos" && n === 0 && filtro !== f.id}
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium disabled:opacity-40 aria-checked:border-slate-800 aria-checked:bg-slate-800 aria-checked:text-slate-50 ${f.alerta && n ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-300 bg-white text-slate-700"}`}
              >
                {f.rotulo}
                <span className="rounded-full bg-black/10 px-1.5 text-xs font-semibold">{n}</span>
              </button>
            );
          })}
        </div>
      </div>
      {filtrando && (
        <p className="mb-3 text-sm text-slate-600">
          Mostrando {visiveis.length} de {linhas.length}.{" "}
          <button type="button" onClick={limpar} className="font-semibold text-marca-700 underline">Limpar filtros</button>
        </p>
      )}

      {visiveis.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          Nenhum atendimento com esses filtros.
        </p>
      ) : (
        <>
          {/* Computador: tabela com as informações principais e atalhos. */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white lg:block">
            <table className="w-full table-fixed text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-16 px-3 py-2">Nº</th>
                  <th className="w-[24%] px-3 py-2">Veículo</th>
                  <th className="w-[17%] px-3 py-2">Cliente</th>
                  <th className="w-[19%] px-3 py-2">Etapa</th>
                  <th className="w-[12%] px-3 py-2">Mecânico</th>
                  <th className="w-[12%] px-3 py-2">Entrada · previsão</th>
                  {editor && <th className="w-[12%] px-3 py-2">Orçamento</th>}
                  <th className="w-40 px-3 py-2 text-right"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiveis.map((l) => (
                  <tr key={l.id} className={`align-top hover:bg-slate-50 ${l.atrasado ? "bg-red-50/40" : ""}`}>
                    <td className="px-3 py-3 font-bold text-slate-500">
                      <Link href={`/atendimentos/${l.id}`} className="hover:text-marca-700">#{l.numero}</Link>
                    </td>
                    <td className="px-3 py-3">
                      <Link href={`/atendimentos/${l.id}`} className="flex min-w-0 items-start gap-2 hover:text-marca-700">
                        <LogoMarca marca={l.marca} tamanho="sm" />
                        <span className="min-w-0">
                          <span className="inline-block whitespace-nowrap rounded border-2 border-slate-800 px-1.5 font-mono text-xs font-bold tracking-wider">{l.placa}</span>
                          <span className="mt-1 block truncate font-medium">{semCaixaAlta(l.modelo) || "Veículo"}</span>
                          {l.detalhe && <span className="block truncate text-xs text-slate-500">{l.detalhe}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <p className="truncate font-medium">{semCaixaAlta(l.cliente)}</p>
                      {l.telefoneFormatado && <p className="truncate text-xs text-slate-500">{l.telefoneFormatado}</p>}
                      {l.relato && <p className="mt-1 line-clamp-2 text-xs italic text-slate-500" title={l.relato}>“{l.relato}”</p>}
                    </td>
                    <td className="px-3 py-3">
                      <StatusEtiqueta status={l.status} atrasado={l.atrasado} />
                      <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-600">
                        {l.naEtapa && (
                          <span className={`inline-flex items-center gap-1 ${l.naEtapa.parado ? "rounded bg-amber-100 px-1 font-semibold text-amber-800" : ""}`} title="Tempo nesta etapa">
                            <Icone nome="relogio" className="h-3.5 w-3.5" />{l.naEtapa.texto}{l.naEtapa.parado && " · parado"}
                          </span>
                        )}
                        {l.rodando && <span className="font-semibold text-marca-700">● em andamento</span>}
                        {l.semChecklist && !["entregue", "cancelado"].includes(l.status) && (
                          <span className="rounded bg-red-50 px-1 font-semibold text-red-700">sem check-list</span>
                        )}
                      </div>
                      {l.total > 0 && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full bg-green-500" style={{ width: `${Math.round((l.concluidas / l.total) * 100)}%` }} />
                          </div>
                          <span className="text-xs text-slate-500">{l.concluidas}/{l.total}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {l.mecanico
                        ? <span className="inline-flex items-center gap-1"><Icone nome="chave" className="h-3.5 w-3.5 text-slate-500" />{l.mecanico}</span>
                        : <span className="text-slate-400">—</span>}
                      {l.box && <p className="text-xs text-slate-500">{rotuloBox(l.box)}</p>}
                    </td>
                    <td className="px-3 py-3">
                      <p>{l.entrada}</p>
                      {l.previsao && (
                        <p className={`text-xs ${l.atrasado ? "font-semibold text-red-700" : "text-slate-500"}`}>
                          {l.atrasado ? "Atrasado · " : "Prev. "}{l.previsao}
                        </p>
                      )}
                    </td>
                    {editor && (
                      <td className="px-3 py-3">
                        {l.orcamento && ORCAMENTO[l.orcamento.status] ? (
                          <>
                            <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${ORCAMENTO[l.orcamento.status].cor}`}>{ORCAMENTO[l.orcamento.status].rotulo}</span>
                            {l.orcamento.valor > 0 && <p className="mt-0.5 font-semibold tabular-nums">{moeda(l.orcamento.valor)}</p>}
                          </>
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                    )}
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <ContatoRapido telefone={l.telefone} nome={l.cliente} />
                        <Atalhos linha={l} editor={editor} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular e tablet: cartões. */}
          <ul className="grid gap-2 sm:grid-cols-2 lg:hidden">
            {visiveis.map((l) => (
              <li key={l.id} className={`rounded-xl border bg-white p-3 ${l.atrasado ? "border-red-300" : "border-slate-200"}`}>
                <Link href={`/atendimentos/${l.id}`} className="block hover:text-marca-700">
                  <div className="flex items-center gap-2">
                    <LogoMarca marca={l.marca} tamanho="sm" />
                    <span className="whitespace-nowrap rounded border-2 border-slate-800 px-1.5 font-mono text-xs font-bold tracking-wider">{l.placa}</span>
                    <span className="ml-auto text-xs font-semibold text-slate-500">#{l.numero}</span>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-medium">
                    {semCaixaAlta(l.modelo) || "Veículo"}{l.detalhe && <span className="font-normal text-slate-500"> · {l.detalhe}</span>}
                  </p>
                  <p className="truncate text-sm text-slate-500">{semCaixaAlta(l.cliente)}</p>
                </Link>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <StatusEtiqueta status={l.status} atrasado={l.atrasado} />
                  {l.naEtapa && (
                    <span className={`inline-flex items-center gap-1 ${l.naEtapa.parado ? "rounded bg-amber-100 px-1 font-semibold text-amber-800" : ""}`}>
                      <Icone nome="relogio" className="h-3.5 w-3.5" />{l.naEtapa.texto}{l.naEtapa.parado && " · parado"}
                    </span>
                  )}
                  {l.mecanico && <span className="inline-flex items-center gap-1"><Icone nome="chave" className="h-3.5 w-3.5" />{l.mecanico}</span>}
                  {l.semChecklist && !["entregue", "cancelado"].includes(l.status) && <span className="rounded bg-red-50 px-1 font-semibold text-red-700">sem check-list</span>}
                  {l.previsao && <span className={l.atrasado ? "font-semibold text-red-700" : ""}>{l.atrasado ? "Atrasado · " : "Prev. "}{l.previsao}</span>}
                </div>
                {editor && l.orcamento && ORCAMENTO[l.orcamento.status] && (
                  <p className={`mt-2 flex justify-between gap-2 rounded px-2 py-1 text-xs font-semibold ${ORCAMENTO[l.orcamento.status].cor}`}>
                    <span>Orçamento: {ORCAMENTO[l.orcamento.status].rotulo.toLowerCase()}</span>
                    {l.orcamento.valor > 0 && <span>{moeda(l.orcamento.valor)}</span>}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-1 border-t border-slate-100 pt-2">
                  <ContatoRapido telefone={l.telefone} nome={l.cliente} />
                  <span className="ml-auto flex gap-1"><Atalhos linha={l} editor={editor} /></span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Orçamento e check-list sem passar pelo resumo do atendimento. */
function Atalhos({ linha, editor }: { linha: LinhaAtendimento; editor: boolean }) {
  const botao = "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:bg-slate-100";
  return (
    <>
      {editor && (
        <Link href={`/atendimentos/${linha.id}?aba=orcamento`} title="Orçamento" aria-label={`Orçamento do nº ${linha.numero}`} className={botao}>
          <Icone nome="dinheiro" className="h-5 w-5" />
        </Link>
      )}
      <Link
        href={`/atendimentos/${linha.id}/checklist`}
        title={linha.semChecklist ? "Fazer check-list" : "Check-list"}
        aria-label={`Check-list do nº ${linha.numero}`}
        className={`${botao} ${linha.semChecklist && !["entregue", "cancelado"].includes(linha.status) ? "border-red-300 text-red-700" : ""}`}
      >
        <Icone nome="check" className="h-5 w-5" />
      </Link>
    </>
  );
}
