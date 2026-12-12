"use client";
import { useState } from "react";

/** Link com botão de copiar e de compartilhar no WhatsApp. */
export function CopiarLink({ link }: { link: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = `Uso o AutoSyn para organizar a oficina (check-list, orçamento pelo WhatsApp, pátio). Faça o teste grátis: ${link}`;
  return (
    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
      <input readOnly value={link} aria-label="Seu link de indicação" onFocus={(e) => e.currentTarget.select()}
        className="min-h-10 w-full min-w-0 flex-1 rounded-lg border border-green-200 bg-white px-3 text-sm text-slate-800" />
      <div className="flex gap-2">
        <button type="button" className="botao-3d botao-3d-claro min-h-10 rounded-lg border border-green-300 bg-white px-3 font-semibold hover:bg-green-100"
          onClick={async () => { try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sem permissão */ } }}>
          {copiado ? "Copiado!" : "Copiar"}
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"
          className="flex min-h-10 items-center rounded-lg bg-green-600 px-3 font-semibold text-white hover:bg-green-700">
          WhatsApp
        </a>
      </div>
    </div>
  );
}
