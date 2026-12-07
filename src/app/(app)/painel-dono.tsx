"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { Passo } from "@/lib/primeiros-passos";

const CHAVE = "follow-passos-ocultos";
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const ler = () => { try { return localStorage.getItem(CHAVE) === "1"; } catch { return false; } };

/** Roteiro de configuração da oficina nova. Some sozinho quando tudo estiver feito; dá para esconder antes. */
export function PrimeirosPassos({ passos }: { passos: Passo[] }) {
  const oculto = useSyncExternalStore(assinar, ler, () => false);
  const feitos = passos.filter((p) => p.feito).length;
  if (oculto || feitos === passos.length) return null;
  const pct = Math.round((feitos / passos.length) * 100);

  function esconder() {
    try { localStorage.setItem(CHAVE, "1"); } catch { /* sem armazenamento */ }
    ouvintes.forEach((f) => f());
  }

  return (
    <section aria-labelledby="titulo-passos" className="mb-6 rounded-xl border border-marca-100 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-passos" className="font-semibold">Primeiros passos · {feitos} de {passos.length}</h2>
        <button type="button" onClick={esconder} className="text-xs font-medium text-slate-500 underline hover:text-slate-700">Esconder</button>
      </div>
      <div className="my-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Configuração da oficina">
        <div className="h-full rounded-full bg-marca-600" style={{ width: `${pct}%` }} />
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {passos.map((p) => (
          <li key={p.id}>
            <Link href={p.href} className={`flex min-h-11 items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 ${p.feito ? "text-slate-400" : ""}`}>
              <span aria-hidden className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${p.feito ? "bg-green-100 text-green-700" : "border-2 border-slate-300"}`}>
                {p.feito ? "✓" : ""}
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-medium ${p.feito ? "line-through" : ""}`}>{p.titulo}{p.feito && <span className="sr-only"> (feito)</span>}</span>
                {!p.feito && <span className="block text-xs text-slate-500">{p.detalhe}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
