"use client";
import { useSyncExternalStore } from "react";
import { CHAVE_TEMA, CHAVE_TEXTO, lerTema, lerTexto, type Tema, type Texto } from "@/lib/aparencia";

// Preferências do aparelho como "loja externa": lê do localStorage e avisa quem usa quando mudar.
const ouvintes = new Set<() => void>();
function assinar(f: () => void) {
  ouvintes.add(f);
  window.addEventListener("storage", f);
  return () => { ouvintes.delete(f); window.removeEventListener("storage", f); };
}
function ler(chave: string) {
  try { return localStorage.getItem(chave); } catch { return null; }
}
function gravar(chave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch { /* sem armazenamento (navegação privada): vale só até recarregar */ }
  (window as unknown as { __aplicarAparencia?: () => void }).__aplicarAparencia?.();
  ouvintes.forEach((f) => f());
}

const TEMAS: { valor: Tema; rotulo: string }[] = [
  { valor: "auto", rotulo: "Automático" },
  { valor: "claro", rotulo: "Claro" },
  { valor: "escuro", rotulo: "Escuro" },
];

/** Escolha de tema (automático/claro/escuro) e de texto maior. Fica no menu da pessoa. */
export function PreferenciasAparencia({ escuroFixo = false }: { escuroFixo?: boolean }) {
  const tema = useSyncExternalStore(assinar, () => lerTema(ler(CHAVE_TEMA)), () => "auto" as Tema);
  const texto = useSyncExternalStore(assinar, () => lerTexto(ler(CHAVE_TEXTO)), () => "normal" as Texto);

  // Na barra lateral (fundo escuro fixo) as cores são claras; no menu do celular seguem o tema.
  const caixa = escuroFixo ? "border-[#334155] bg-[#1e293b]" : "border-slate-200 bg-slate-100";
  const botao = escuroFixo
    ? "text-[#cbd5e1] aria-checked:bg-[#334155] aria-checked:text-white"
    : "text-slate-600 aria-checked:bg-white aria-checked:text-slate-900 aria-checked:shadow-sm";
  const rotulo = escuroFixo ? "text-[#94a3b8]" : "text-slate-500";

  return (
    <div className="flex flex-col gap-2">
      <p className={`text-xs font-medium ${rotulo}`} id="rotulo-tema">Aparência</p>
      <div role="radiogroup" aria-labelledby="rotulo-tema" className={`grid grid-cols-3 gap-0.5 rounded-lg border p-0.5 ${caixa}`}>
        {TEMAS.map((t) => (
          <button
            key={t.valor}
            type="button"
            role="radio"
            aria-checked={tema === t.valor}
            onClick={() => gravar(CHAVE_TEMA, t.valor === "auto" ? null : t.valor)}
            className={`min-h-9 rounded-md px-1 text-xs font-medium ${botao}`}
          >
            {t.rotulo}
          </button>
        ))}
      </div>
      <label className={`flex min-h-9 cursor-pointer items-center justify-between gap-2 text-xs font-medium ${escuroFixo ? "text-[#cbd5e1]" : "text-slate-700"}`}>
        Texto maior
        <input
          type="checkbox"
          role="switch"
          checked={texto === "grande"}
          onChange={(e) => gravar(CHAVE_TEXTO, e.target.checked ? "grande" : null)}
          className="h-5 w-5 accent-[#ea580c]"
        />
      </label>
    </div>
  );
}
