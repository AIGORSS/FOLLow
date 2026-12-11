/**
 * Animação de carregamento: um carrinho andando (rodas girando, estrada correndo).
 * Usada na abertura do site e entre as telas (loading.tsx).
 * As animações ficam em globals.css (classes carro-*) e param com "reduzir movimento".
 */
export function CarroAnimado({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 60" className={`carro-animado ${className}`} aria-hidden focusable="false">
      {/* estrada */}
      <line className="carro-estrada" x1="2" y1="53" x2="118" y2="53" strokeWidth="2" strokeLinecap="round" strokeDasharray="10 6" />
      {/* vento atrás do carro */}
      <g className="carro-vento" strokeWidth="2" strokeLinecap="round">
        <line x1="0" y1="27" x2="7" y2="27" />
        <line x1="2" y1="34" x2="10" y2="34" style={{ animationDelay: "0.25s" }} />
        <line x1="0" y1="41" x2="5" y2="41" style={{ animationDelay: "0.5s" }} />
      </g>
      {/* carroceria (balança de leve) */}
      <g className="carro-corpo">
        <path
          d="M12 41V33q0-4.5 5-5.5L32 25l11-10q3-3 8-3h23q5 0 8 3.5L91 25l13 2q7 1.5 7 7v7q0 2-2 2H14q-2 0-2-2z"
          fill="#2563eb"
        />
        <path d="M46 16h13v8.5H37z" className="carro-vidro" />
        <path d="M63 16h11q3.5 0 5.5 2.5l6 6H63z" className="carro-vidro" />
        <path d="M61 26v14" stroke="#1d4ed8" strokeWidth="1" />
        <rect x="65" y="29" width="5" height="1.6" rx="0.8" fill="#1d4ed8" />
        <rect x="106" y="30" width="5" height="3" rx="1" fill="#fde68a" />
        <rect x="12" y="30" width="3" height="3.5" rx="1" fill="#dc2626" />
      </g>
      {/* rodas */}
      {[33, 89].map((x) => (
        <g key={x}>
          <path d={`M${x - 10.5} 43a10.5 10.5 0 0 1 21 0z`} className="carro-caixa" />
          <circle cx={x} cy="43" r="8.5" fill="#1f2937" />
          <g className="carro-roda">
            <circle cx={x} cy="43" r="4.5" fill="#cbd5e1" />
            <path d={`M${x} 38.5v9M${x - 4.5} 43h9`} stroke="#64748b" strokeWidth="1.6" />
          </g>
        </g>
      ))}
    </svg>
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
      <CarroAnimado className="w-36 sm:w-44" />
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
