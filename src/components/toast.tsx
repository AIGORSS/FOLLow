"use client";
import { useEffect, useState } from "react";

type Tipo = "sucesso" | "erro" | "info";
type Aviso = { id: number; texto: string; tipo: Tipo };

const EVENTO = "follow:toast";

/** Mostra um aviso curto no rodapé da tela (some sozinho). Pode ser chamado de qualquer componente do cliente. */
export function avisar(texto: string, tipo: Tipo = "sucesso") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<Omit<Aviso, "id">>(EVENTO, { detail: { texto, tipo } }));
}

const CORES: Record<Tipo, string> = {
  sucesso: "bg-[#166534] text-white",
  erro: "bg-[#991b1b] text-white",
  info: "bg-[#0f172a] text-white",
};
const ICONES: Record<Tipo, string> = { sucesso: "✓", erro: "!", info: "i" };

export function Toasts() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  useEffect(() => {
    let seq = 0;
    const ouvir = (e: Event) => {
      const { texto, tipo } = (e as CustomEvent<Omit<Aviso, "id">>).detail;
      const id = ++seq;
      setAvisos((a) => [...a.slice(-2), { id, texto, tipo }]);
      setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === "erro" ? 6000 : 3000);
    };
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-60"
    >
      {avisos.map((a) => (
        <div
          key={a.id}
          role={a.tipo === "erro" ? "alert" : "status"}
          className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium shadow-lg animate-[entrar_.2s_ease-out] ${CORES[a.tipo]}`}
        >
          <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-bold">{ICONES[a.tipo]}</span>
          {a.texto}
        </div>
      ))}
    </div>
  );
}
