"use client";
import { useRouter } from "next/navigation";
import { Icone } from "@/components/icone";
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
      <span className="relative block min-w-0 flex-1">
      <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        id="busca-veiculo"
        type="search"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Placa, marca ou modelo (ex.: civic 2018)"
        autoComplete="off"
        maxLength={60}
        className="campo-moderno min-h-11 w-full min-w-0 pl-9 pr-3 text-base"
      />
      </span>
      <Botao type="submit">Buscar</Botao>
    </form>
  );
}
