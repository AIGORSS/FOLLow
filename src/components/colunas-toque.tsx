"use client";
import { useState } from "react";

/**
 * Colunas de uma série (uma cor) que respondem a mouse, toque e teclado:
 * a coluna escolhida fica destacada e o valor aparece no topo. Começa no último dia.
 */
export function ColunasToque({ dados, rotulos, valores, curtos, titulo, vazio }: {
  dados: { dia: string; valor: number }[];
  /** Rótulo curto de cada dia (ex.: "seg 30/11"). */
  rotulos: string[];
  /** Valor já formatado de cada dia (ex.: "R$ 140,00"). */
  valores: string[];
  /** Valor curto mostrado em cima de cada coluna (ex.: "1,4 mil"). */
  curtos?: string[];
  titulo: string;
  vazio: string;
}) {
  const [sel, setSel] = useState(dados.length - 1);
  const max = Math.max(0, ...dados.map((d) => d.valor));
  const total = dados.reduce((s, d) => s + d.valor, 0);
  if (max === 0) return <p className="py-6 text-center text-sm text-slate-500">{vazio}</p>;

  return (
    <figure>
      <p className="mb-2 text-sm" aria-live="polite">
        <span className="font-semibold tabular-nums">{valores[sel]}</span>
        <span className="text-slate-500"> · {rotulos[sel]}</span>
        <span className="sr-only"> ({titulo}; total {total})</span>
      </p>
      <div className="flex items-end gap-1 border-b border-slate-200" style={{ height: 120 }} role="group" aria-label={titulo}>
        {dados.map((d, i) => (
          <button
            key={d.dia}
            type="button"
            aria-label={`${rotulos[i]}: ${valores[i]}`}
            aria-pressed={i === sel}
            onMouseEnter={() => setSel(i)}
            onFocus={() => setSel(i)}
            onClick={() => setSel(i)}
            className="group flex h-full flex-1 flex-col justify-end rounded-t focus-visible:outline-2 focus-visible:outline-marca-600"
          >
            {curtos?.[i] && <span aria-hidden className="mb-0.5 block truncate text-center text-[11px] font-medium tabular-nums text-slate-600">{curtos[i]}</span>}
            {/* Cor neutra; só a coluna escolhida ganha a cor da marca. */}
            <span
              className={`block w-full rounded-t ${i === sel ? "bg-marca-600" : "bg-slate-300 group-hover:bg-slate-400"}`}
              style={{ height: d.valor > 0 ? `max(3px, ${(d.valor / max) * 85}%)` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-[11px] text-slate-500" aria-hidden>
        {rotulos.map((r, i) => (
          <span key={dados[i].dia} className={`flex-1 truncate text-center ${i === sel ? "font-semibold text-slate-800" : ""}`}>{r.split(" ")[0]}</span>
        ))}
      </div>
    </figure>
  );
}
