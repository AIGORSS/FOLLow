"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Botao } from "@/components/ui";

/** Busca de veículos: placa, marca, modelo, ano ou motorização ("civic 2018", "honda 2.0"). */
export function BuscaPlaca({ inicial = "" }: { inicial?: string }) {
  const router = useRouter();
  const [texto, setTexto] = useState(inicial);
  return (
    <form
      role="search"
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/veiculos?q=${encodeURIComponent(texto.trim())}`);
      }}
    >
      <label htmlFor="busca-veiculo" className="sr-only">Placa, marca ou modelo</label>
      <input
        id="busca-veiculo"
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Placa, marca ou modelo (ex.: civic 2018)"
        autoComplete="off"
        maxLength={60}
        className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-500"
      />
      <Botao type="submit">Buscar</Botao>
    </form>
  );
}
