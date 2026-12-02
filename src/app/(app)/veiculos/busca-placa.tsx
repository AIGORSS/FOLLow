"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Botao } from "@/components/ui";
import { normalizarPlaca } from "@/lib/validacao";

export function BuscaPlaca({ inicial = "" }: { inicial?: string }) {
  const router = useRouter();
  const [placa, setPlaca] = useState(inicial);
  return (
    <form
      role="search"
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/veiculos?q=${encodeURIComponent(normalizarPlaca(placa))}`);
      }}
    >
      <label htmlFor="busca-placa" className="sr-only">Placa</label>
      <input
        id="busca-placa"
        value={placa}
        onChange={(e) => setPlaca(e.target.value.toUpperCase())}
        placeholder="ABC1D23"
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={8}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-lg uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-marca-500"
      />
      <Botao type="submit">Buscar</Botao>
    </form>
  );
}
