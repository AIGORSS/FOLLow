"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Reconhecimento = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
};

function construtor(): (new () => Reconhecimento) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => Reconhecimento) | null;
}

const nada = () => () => {};

/**
 * Botão de microfone: transcreve a fala (pt-BR) e entrega o texto em `onTexto`.
 * Some quando o navegador não suporta reconhecimento de voz.
 */
export function BotaoDitado({ onTexto, rotulo }: { onTexto: (texto: string) => void; rotulo: string }) {
  const suportado = useSyncExternalStore(nada, () => construtor() !== null, () => false);
  const [ouvindo, setOuvindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const rec = useRef<Reconhecimento | null>(null);
  const destino = useRef(onTexto);
  useEffect(() => { destino.current = onTexto; }, [onTexto]);
  useEffect(() => () => rec.current?.stop(), []);

  if (!suportado) return null;

  function alternar() {
    if (ouvindo) { rec.current?.stop(); return; }
    const C = construtor();
    if (!C) return;
    const r = new C();
    r.lang = "pt-BR";
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (e) => {
      let texto = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) texto += e.results[i][0].transcript;
      if (texto.trim()) destino.current(texto.trim());
    };
    r.onerror = (e) => setErro(e.error === "not-allowed" ? "Permita o microfone no navegador." : "Não entendi, tente de novo.");
    r.onend = () => setOuvindo(false);
    setErro(null);
    rec.current = r;
    r.start();
    setOuvindo(true);
  }

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={alternar}
        aria-label={ouvindo ? "Parar ditado" : `Ditar: ${rotulo}`}
        aria-pressed={ouvindo}
        title={ouvindo ? "Ouvindo… toque para parar" : "Ditar por voz"}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-lg ${
          ouvindo ? "animate-pulse border-red-600 bg-red-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
        }`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
      {erro && <span role="status" className="text-xs text-red-700">{erro}</span>}
    </span>
  );
}

/** Junta o texto ditado ao que já estava escrito. */
export const juntarTexto = (atual: string | null | undefined, novo: string, max: number) =>
  [atual?.trim(), novo].filter(Boolean).join(atual?.trim().match(/[.!?]$/) ? " " : atual?.trim() ? ", " : "").slice(0, max);
