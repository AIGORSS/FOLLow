"use client";
import { useEffect, useRef, type ReactNode, type SyntheticEvent } from "react";

/**
 * Botão "⋯" com ações menos usadas (ou perigosas, como Excluir), para não ficarem
 * em destaque ao lado da ação principal. Fecha ao clicar fora, numa opção ou com Esc.
 */
export function MaisAcoes({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fechar = (e: Event) => {
      const el = ref.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", fechar);
    document.addEventListener("keydown", fechar);
    return () => { document.removeEventListener("pointerdown", fechar); document.removeEventListener("keydown", fechar); };
  }, []);
  return (
    <details ref={ref} className="relative" onToggle={manterNaTela}>
      <summary
        aria-label={rotulo}
        title="Mais ações"
        className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 [&::-webkit-details-marker]:hidden"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden>
          <path d="M5 12h.01M12 12h.01M19 12h.01" />
        </svg>
      </summary>
      <div
        className="absolute right-0 z-20 mt-1 min-w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        onClick={() => { if (ref.current) ref.current.open = false; }}
      >
        {children}
      </div>
    </details>
  );
}

/**
 * Ao abrir um <details> com menu flutuante (alinhado à direita do botão), vira o menu para a
 * esquerda do botão se ele fosse sair da tela (botão perto da borda esquerda no celular).
 */
export function manterNaTela(e: SyntheticEvent<HTMLDetailsElement>) {
  const det = e.currentTarget;
  const menu = det.lastElementChild as HTMLElement | null;
  if (!det.open || !menu || menu.tagName === "SUMMARY") return;
  menu.style.left = "";
  menu.style.right = "";
  const r = menu.getBoundingClientRect();
  if (r.left < 8) { menu.style.left = "0"; menu.style.right = "auto"; }
  else if (r.right > document.documentElement.clientWidth - 8) { menu.style.right = "0"; menu.style.left = "auto"; }
}
