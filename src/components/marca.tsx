/** Símbolo do AutoSyn: "A" com uma seta para a frente (movimento/sincronia) sobre azul elétrico.
 *  Cor sólida (sem gradiente por id): um id repetido dentro de um bloco oculto some nas outras cópias. */
export function Simbolo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={`shrink-0 ${className}`} aria-hidden focusable="false">
      <rect width="64" height="64" rx="15" fill="#2563eb" />
      <path d="M11 50 L27 13 L43 50" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 37 H51 M44.5 30.5 L51 37 L44.5 43.5" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Marca completa (símbolo + "AutoSyn"). `claro` = sobre fundo escuro. O tamanho segue o font-size do pai. */
export function Logo({ claro = false, className = "" }: { claro?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.35em] font-extrabold tracking-tight ${claro ? "text-white" : "text-slate-900"} ${className}`}>
      <Simbolo className="h-[1.15em] w-[1.15em]" />
      <span>
        Auto<span className={claro ? "text-[#60a5fa]" : "text-marca-600"}>Syn</span>
      </span>
    </span>
  );
}
