"use client";

export function BotaoImprimir() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="botao-3d botao-3d-escuro inline-flex min-h-11 items-center rounded-lg border border-current/40 bg-white/15 px-3 text-sm font-semibold text-current hover:bg-white/25 print:hidden"
    >
      <span className="hidden sm:inline">Salvar em PDF / imprimir</span><span className="sm:hidden">PDF</span>
    </button>
  );
}
