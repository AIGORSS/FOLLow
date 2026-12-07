"use client";
import { useSyncExternalStore } from "react";

/** Preferência simples guardada no aparelho (localStorage), compartilhada entre componentes. */
const ouvintes = new Set<() => void>();
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

function ler(chave: string): string | null {
  try { return localStorage.getItem(chave); } catch { return null; }
}

export function usePreferenciaLocal(chave: string, padrao: string): [string, (v: string) => void] {
  const valor = useSyncExternalStore(assinar, () => ler(chave) ?? padrao, () => padrao);
  const gravar = (v: string) => {
    try { localStorage.setItem(chave, v); } catch { /* sem armazenamento */ }
    ouvintes.forEach((f) => f());
  };
  return [valor, gravar];
}
