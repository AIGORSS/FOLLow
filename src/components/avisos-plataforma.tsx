"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { fecharAvisoPlataforma } from "@/app/(app)/plataforma-avisos-actions";

export type AvisoPlataforma = { id: string; titulo: string; texto: string; tipo: "novidade" | "manutencao" | "importante"; link: string | null };

const ESTILO = {
  novidade: "border-sky-200 bg-sky-50 text-sky-950",
  manutencao: "border-amber-200 bg-amber-50 text-amber-950",
  importante: "border-red-200 bg-red-50 text-red-950",
} as const;
const ICONE = { novidade: "✨", manutencao: "🛠️", importante: "⚠️" } as const;

/** Avisos da AutoSyn para as oficinas, no topo do app, até a pessoa fechar. */
export function AvisosPlataforma({ avisos }: { avisos: AvisoPlataforma[] }) {
  const [fechados, setFechados] = useState<string[]>([]);
  const [, iniciar] = useTransition();
  const visiveis = avisos.filter((a) => !fechados.includes(a.id));
  if (visiveis.length === 0) return null;
  return (
    <div className="flex flex-col">
      {visiveis.map((a) => {
        const externo = a.link?.startsWith("https://");
        return (
          <div key={a.id} role="status" className={`border-b px-4 py-2.5 text-sm ${ESTILO[a.tipo] ?? ESTILO.novidade}`}>
            <div className="mx-auto flex max-w-6xl items-start justify-between gap-3">
              <p className="min-w-0">
                <span aria-hidden>{ICONE[a.tipo] ?? "✨"} </span>
                <strong>{a.titulo}</strong> <span className="whitespace-pre-line">{a.texto}</span>
                {a.link && (externo
                  ? <> <a href={a.link} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Saiba mais</a></>
                  : <> <Link href={a.link} className="font-semibold underline">Abrir</Link></>)}
              </p>
              <button type="button" aria-label="Fechar aviso" className="-my-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
                onClick={() => { setFechados((f) => [...f, a.id]); iniciar(() => fecharAvisoPlataforma(a.id)); }}>
                ✕
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
