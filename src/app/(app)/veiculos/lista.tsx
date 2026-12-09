"use client";
import Link from "next/link";
import { useState } from "react";
import type { StatusAtendimento } from "@/lib/tipos";
import { Icone } from "@/components/icone";
import { ContatoRapido } from "@/components/contato";
import { LogoMarca } from "@/components/veiculo/logo-marca";
import { StatusEtiqueta } from "@/components/os/status-etiqueta";

export type LinhaVeiculo = {
  id: string;
  placa: string;
  marca: string | null;
  marcaCurta: string;
  modelo: string;
  versao: string | null;
  ano: number | null;
  cor: string | null;
  motorizacao: string | null;
  combustivel: string | null;
  clienteId: string | null;
  cliente: string;
  telefone: string | null;
  telefoneFormatado: string;
  /** Atendimento em aberto agora (carro na oficina). */
  aberto: { id: string; numero: number; status: StatusAtendimento } | null;
  visitas: number;
  ultimaVisita: string | null;
  diasSemVisita: number | null;
  cadastro: string;
};

/** Sem visita há mais de 6 meses: bom momento para chamar para revisão. */
const DIAS_REVISAO = 180;
const semVisitaLonga = (l: LinhaVeiculo) => !l.aberto && l.diasSemVisita !== null && l.diasSemVisita >= DIAS_REVISAO;

type Filtro = "todos" | "oficina" | "revisao" | "nunca";
const FILTROS: { id: Filtro; rotulo: string; teste: (l: LinhaVeiculo) => boolean }[] = [
  { id: "todos", rotulo: "Todos", teste: () => true },
  { id: "oficina", rotulo: "Na oficina agora", teste: (l) => Boolean(l.aberto) },
  { id: "revisao", rotulo: "Sem visita há 6+ meses", teste: semVisitaLonga },
  { id: "nunca", rotulo: "Nunca atendidos", teste: (l) => l.visitas === 0 },
];

type Ordem = "placa" | "visita" | "visitas" | "cadastro" | "modelo";
const ORDENS: Record<Ordem, { rotulo: string; comparar: (a: LinhaVeiculo, b: LinhaVeiculo) => number }> = {
  placa: { rotulo: "Placa (A–Z)", comparar: (a, b) => a.placa.localeCompare(b.placa) },
  modelo: { rotulo: "Marca e modelo", comparar: (a, b) => `${a.marcaCurta} ${a.modelo}`.localeCompare(`${b.marcaCurta} ${b.modelo}`, "pt-BR") },
  visita: { rotulo: "Visita mais recente", comparar: (a, b) => (a.diasSemVisita ?? 1e9) - (b.diasSemVisita ?? 1e9) },
  visitas: { rotulo: "Mais atendimentos", comparar: (a, b) => b.visitas - a.visitas },
  cadastro: { rotulo: "Cadastrados por último", comparar: (a, b) => b.cadastro.localeCompare(a.cadastro) },
};

const tempo = (dias: number) =>
  dias < 1 ? "hoje" : dias < 60 ? `há ${dias} ${dias === 1 ? "dia" : "dias"}` : dias < 730 ? `há ${Math.floor(dias / 30)} meses` : `há ${Math.floor(dias / 365)} anos`;

export function ListaVeiculos({ linhas, editor, busca }: { linhas: LinhaVeiculo[]; editor: boolean; busca: string }) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [marca, setMarca] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("placa");

  const base = linhas.filter((l) => !marca || l.marcaCurta === marca);
  const visiveis = base.filter(FILTROS.find((f) => f.id === filtro)!.teste).sort(ORDENS[ordem].comparar);
  const marcas = [...new Set(linhas.map((l) => l.marcaCurta).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filtrando = filtro !== "todos" || Boolean(marca);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Filtrar" className="-mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0">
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
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium disabled:opacity-40 aria-checked:border-slate-800 aria-checked:bg-slate-800 aria-checked:text-slate-50 ${f.id === "revisao" && n ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-300 bg-white text-slate-700"}`}
              >
                {f.rotulo}
                <span className="rounded-full bg-black/10 px-1.5 text-xs font-semibold">{n}</span>
              </button>
            );
          })}
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto">
          {marcas.length > 1 && (
            <select aria-label="Marca" value={marca} onChange={(e) => setMarca(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">Todas as marcas</option>
              {marcas.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
          <select aria-label="Ordenar" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
            {(Object.keys(ORDENS) as Ordem[]).map((o) => <option key={o} value={o}>{ORDENS[o].rotulo}</option>)}
          </select>
        </div>
      </div>
      {(filtrando || busca) && (
        <p className="mb-3 text-sm text-slate-600">
          Mostrando {visiveis.length} de {linhas.length}.{" "}
          {filtrando && <button type="button" onClick={() => { setFiltro("todos"); setMarca(""); }} className="font-semibold text-marca-700 underline">Limpar filtros</button>}
          {busca && <Link href="/veiculos" className="ml-2 font-semibold text-marca-700 underline">Limpar busca</Link>}
        </p>
      )}

      {visiveis.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">Nenhum veículo com esses filtros.</p>
      ) : (
        <>
          {/* Computador: tabela. */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white lg:block">
            <table className="w-full table-fixed text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="w-[28%] px-3 py-2">Veículo</th>
                  <th className="w-[17%] px-3 py-2">Ficha</th>
                  <th className="w-[18%] px-3 py-2">Dono</th>
                  <th className="w-[22%] px-3 py-2">Situação</th>
                  <th className="w-64 px-3 py-2"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visiveis.map((l) => (
                  <tr key={l.id} className="align-top hover:bg-slate-50">
                    <td className="px-3 py-3">
                      <Link href={`/veiculos/${l.id}`} className="flex min-w-0 items-center gap-3 hover:text-marca-700">
                        <LogoMarca marca={l.marca} />
                        <span className="min-w-0">
                          <span className="inline-block whitespace-nowrap rounded border-2 border-slate-800 px-1.5 font-mono text-xs font-bold tracking-wider">{l.placa}</span>
                          <span className="mt-1 block truncate font-medium">{[l.marcaCurta, l.modelo].filter(Boolean).join(" ") || "—"}</span>
                          {l.versao && <span className="block truncate text-xs text-slate-500">{l.versao}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      <p>{[l.ano, l.cor].filter(Boolean).join(" · ") || "—"}</p>
                      {(l.motorizacao || l.combustivel) && <p className="text-xs text-slate-500">{[l.motorizacao, l.combustivel].filter(Boolean).join(" · ")}</p>}
                    </td>
                    <td className="px-3 py-3">
                      {l.clienteId
                        ? <Link href={`/clientes/${l.clienteId}`} className="block truncate font-medium hover:text-marca-700">{l.cliente}</Link>
                        : <span className="text-slate-400">—</span>}
                      {l.telefoneFormatado && <p className="truncate text-xs text-slate-500">{l.telefoneFormatado}</p>}
                    </td>
                    <td className="px-3 py-3"><Situacao linha={l} /></td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <ContatoRapido telefone={l.telefone} nome={l.cliente} />
                        <Atalho linha={l} editor={editor} />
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
              <li key={l.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <Link href={`/veiculos/${l.id}`} className="flex items-center gap-3 hover:text-marca-700">
                  <LogoMarca marca={l.marca} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {[l.marcaCurta, l.modelo].filter(Boolean).join(" ") || "—"}
                    </span>
                    <span className="block truncate text-sm text-slate-500">
                      {[l.ano, l.motorizacao, l.combustivel, l.cor].filter(Boolean).join(" · ") || l.versao || ""}
                    </span>
                  </span>
                  <span className="whitespace-nowrap rounded border-2 border-slate-800 px-1.5 font-mono text-xs font-bold tracking-wider">{l.placa}</span>
                </Link>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  {l.cliente && <span className="font-medium text-slate-700">{l.cliente}</span>}
                  <Situacao linha={l} compacta />
                </div>
                <div className="mt-2 flex items-center gap-1 border-t border-slate-100 pt-2">
                  <ContatoRapido telefone={l.telefone} nome={l.cliente} />
                  <span className="ml-auto"><Atalho linha={l} editor={editor} /></span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Na oficina agora (com a etapa) ou quando veio pela última vez. */
function Situacao({ linha: l, compacta = false }: { linha: LinhaVeiculo; compacta?: boolean }) {
  if (l.aberto) {
    return (
      <Link href={`/atendimentos/${l.aberto.id}`} className={`inline-flex flex-wrap items-center gap-1.5 hover:underline ${compacta ? "" : "flex-col items-start"}`}>
        <StatusEtiqueta status={l.aberto.status} />
        <span className="text-xs text-slate-500">Na oficina · nº {l.aberto.numero}</span>
      </Link>
    );
  }
  if (l.diasSemVisita === null) return <span className="text-xs text-slate-400">Nunca atendido</span>;
  return (
    <span className={`text-xs ${compacta ? "" : "block"}`}>
      <span className="text-slate-600">Última visita {l.ultimaVisita}{l.visitas > 1 && ` · ${l.visitas} visitas`}</span>
      <span className={`${compacta ? "ml-1" : "block"} ${semVisitaLonga(l) ? "font-semibold text-amber-700" : "text-slate-500"}`}>
        {tempo(l.diasSemVisita)}{semVisitaLonga(l) && " · chamar para revisão"}
      </span>
    </span>
  );
}

/** Abrir atendimento para o carro (ou ir para o aberto). */
function Atalho({ linha: l, editor }: { linha: LinhaVeiculo; editor: boolean }) {
  const botao = "inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-medium";
  if (l.aberto) {
    return (
      <Link href={`/atendimentos/${l.aberto.id}`} className={`${botao} border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}>
        <Icone nome="pasta" className="h-4 w-4" />Atendimento
      </Link>
    );
  }
  if (!editor) return null;
  return (
    <Link href={`/atendimentos/novo?veiculo=${l.id}`} className={`${botao} border-marca-500 bg-marca-50 text-marca-700 hover:bg-marca-100`}>
      + Atendimento
    </Link>
  );
}
