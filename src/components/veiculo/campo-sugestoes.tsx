"use client";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { normalizarNome } from "@/lib/frota-brasil";

export type OpcaoSugestao = { valor: string; grupo?: string; icone?: ReactNode; detalhe?: string };

const MAX = 80;

/**
 * Campo de texto livre com lista de sugestões (marca, modelo, versão). Ao tocar, mostra a lista
 * inteira; ao digitar, filtra por todas as palavras. Funciona igual no celular e no computador
 * (o <datalist> do iPhone mostra pouco). O valor digitado vale mesmo que não esteja na lista.
 */
export function CampoSugestoes({
  rotulo, name, value, onChange, onEscolher, opcoes, placeholder, erro, dica, maxLength, prefixo, onFocus, carregando,
}: {
  rotulo: string; name: string; value: string; onChange: (v: string) => void; onEscolher?: (v: string) => void;
  opcoes: OpcaoSugestao[]; placeholder?: string; erro?: string; dica?: string; maxLength?: number;
  prefixo?: ReactNode; onFocus?: () => void; carregando?: boolean;
}) {
  const id = useId();
  const listaId = `${id}-lista`;
  const [aberto, setAberto] = useState(false);
  const [filtrar, setFiltrar] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const lista = useRef<HTMLUListElement>(null);

  const visiveis = useMemo(() => {
    const termos = filtrar ? normalizarNome(value).split(" ").filter(Boolean) : [];
    const r = termos.length
      ? opcoes.filter((o) => { const n = normalizarNome(o.valor); return termos.every((t) => n.includes(t)); })
      : opcoes;
    return r.slice(0, MAX);
  }, [opcoes, value, filtrar]);

  function escolher(o: OpcaoSugestao) {
    onChange(o.valor);
    onEscolher?.(o.valor);
    setAberto(false);
    setAtivo(-1);
  }
  function mover(passo: number) {
    if (!visiveis.length) return;
    setAberto(true);
    const prox = (ativo + passo + visiveis.length) % visiveis.length;
    setAtivo(prox);
    lista.current?.querySelector<HTMLElement>(`[data-i="${prox}"]`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-slate-700">{rotulo}</label>
      <div className="relative">
        {prefixo && <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center">{prefixo}</span>}
        <input
          id={id} name={name} value={value} placeholder={placeholder} maxLength={maxLength} autoComplete="off"
          role="combobox" aria-expanded={aberto && visiveis.length > 0} aria-controls={listaId} aria-autocomplete="list"
          aria-activedescendant={ativo >= 0 ? `${id}-o${ativo}` : undefined}
          aria-invalid={erro ? true : undefined}
          className={`min-h-11 w-full rounded-lg border bg-white py-2.5 pr-11 text-base sm:pr-9 focus:outline-none focus:ring-2 focus:ring-marca-500 sm:text-sm ${prefixo ? "pl-14" : "pl-3"} ${erro ? "border-red-400" : "border-slate-300"}`}
          onFocus={() => { setFiltrar(false); setAberto(true); setAtivo(-1); onFocus?.(); }}
          onBlur={() => setAberto(false)}
          onChange={(e) => { onChange(e.target.value); setFiltrar(true); setAberto(true); setAtivo(-1); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); mover(1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); mover(-1); }
            else if (e.key === "Enter" && aberto && ativo >= 0 && visiveis[ativo]) { e.preventDefault(); escolher(visiveis[ativo]); }
            else if (e.key === "Escape") setAberto(false);
          }}
        />
        <button
          type="button" tabIndex={-1} aria-label={`Mostrar opções de ${rotulo.toLowerCase()}`}
          className="absolute inset-y-0 right-0 flex w-11 items-center sm:w-9 justify-center text-slate-400"
          onMouseDown={(e) => { e.preventDefault(); const input = e.currentTarget.previousElementSibling as HTMLInputElement; input.focus(); setFiltrar(false); setAberto((a) => !a); }}
        >▾</button>
        {aberto && (visiveis.length > 0 || carregando) && (
          <ul
            ref={lista} id={listaId} role="listbox" aria-label={rotulo}
            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          >
            {visiveis.map((o, i) => (
              <li key={`${o.grupo ?? ""}:${o.valor}`} role="presentation">
                {o.grupo && o.grupo !== visiveis[i - 1]?.grupo && (
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{o.grupo}</p>
                )}
                <div
                  id={`${id}-o${i}`} data-i={i} role="option" aria-selected={i === ativo}
                  className={`flex cursor-pointer items-center gap-2 px-3 py-2 text-sm ${i === ativo ? "bg-marca-50 text-marca-800" : "hover:bg-slate-50"}`}
                  onMouseDown={(e) => { e.preventDefault(); escolher(o); }}
                >
                  {o.icone}
                  <span className="min-w-0 flex-1 truncate">{o.valor}</span>
                  {o.detalhe && <span className="shrink-0 text-xs text-slate-500">{o.detalhe}</span>}
                </div>
              </li>
            ))}
            {carregando && <li role="presentation" className="px-3 py-2 text-xs text-slate-500">Carregando a tabela FIPE…</li>}
          </ul>
        )}
      </div>
      {erro ? <p className="text-sm text-red-700">{erro}</p> : dica ? <p className="text-xs text-slate-500">{dica}</p> : null}
    </div>
  );
}
