"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Botao } from "@/components/ui";

export function CampoBusca({ inicial = "", focar = false }: { inicial?: string; focar?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState(inicial);
  return (
    <form
      role="search"
      action="/buscar"
      className="flex gap-2"
      onSubmit={(e) => { e.preventDefault(); router.push(`/buscar?q=${encodeURIComponent(q.trim())}`); }}
    >
      <label htmlFor="busca-global" className="sr-only">Buscar</label>
      <input
        id="busca-global"
        name="q"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="ABC1D23, Maria, 11 98888…, #42"
        autoComplete="off"
        autoFocus={focar}
        enterKeyHint="search"
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-500"
      />
      <Botao type="submit">Buscar</Botao>
    </form>
  );
}
