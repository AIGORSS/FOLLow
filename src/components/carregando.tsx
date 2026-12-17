/**
 * Animação de carregamento com a marca AutoSyn: o "A" se desenha, a seta avança,
 * o símbolo pulsa e uma luz percorre a barra sob o nome.
 * Usada na abertura do site e entre as telas (loading.tsx).
 * As animações ficam em globals.css (classes logo-animado*) e param com "reduzir movimento".
 */
export function LogoAnimado({ className = "" }: { className?: string }) {
  return (
    <div className={`logo-animado ${className}`} aria-hidden>
      <div className="logo-animado-simbolo">
        <span className="logo-animado-onda" />
        <svg viewBox="0 0 64 64" focusable="false">
          <rect className="logo-animado-fundo" width="64" height="64" rx="15" fill="#2563eb" />
          <path className="logo-animado-a" pathLength={1} d="M11 50 L27 13 L43 50" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <path className="logo-animado-seta" pathLength={1} d="M19 37 H51 M44.5 30.5 L51 37 L44.5 43.5" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <span className="logo-animado-nome">
        Auto<span className="text-marca-600">Syn</span>
      </span>
      <span className="logo-animado-barra" />
    </div>
  );
}

/** Tela de carregamento entre uma tela e outra. Só aparece se demorar mais que um instante. */
export function TelaCarregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="carregando-surgir flex min-h-[55vh] flex-col items-center justify-center gap-3 text-slate-500"
    >
      <LogoAnimado />
      <p className="text-sm font-medium">{texto}</p>
    </div>
  );
}

/** Mesma tela para os links do cliente (/o, /a, /c, /ag), que não têm o menu do app. */
export function TelaCarregandoPublica() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <TelaCarregando />
    </main>
  );
}
