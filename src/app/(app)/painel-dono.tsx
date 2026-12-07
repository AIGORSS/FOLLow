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

  const faltam = passos.filter((p) => !p.feito);

  return (
    <section aria-labelledby="titulo-passos" className="mb-6 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 id="titulo-passos" className="text-sm font-semibold">Configuração da oficina · {feitos} de {passos.length}</h2>
        <div className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Configuração da oficina">
          <div className="h-full rounded-full bg-green-600" style={{ width: `${pct}%` }} />
        </div>
        <button type="button" onClick={esconder} className="text-xs font-medium text-slate-500 underline hover:text-slate-700">Esconder</button>
      </div>
      {/* Só o que falta: os passos feitos não ocupam espaço. */}
      <ul className="mt-2 flex flex-wrap gap-2">
        {faltam.map((p) => (
          <li key={p.id}>
            <Link href={p.href} title={p.detalhe} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-300 px-3 text-sm font-medium hover:border-marca-500 hover:text-marca-700">
              <span aria-hidden className="h-3 w-3 rounded-full border-2 border-slate-400" />
              {p.titulo} <span aria-hidden>→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
