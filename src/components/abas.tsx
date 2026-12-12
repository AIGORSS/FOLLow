"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Aba, ProximoPasso } from "@/lib/proximo-passo";

export type DefAba = { id: Aba; rotulo: string; contador?: number | string; conteudo: ReactNode };

const TONS: Record<ProximoPasso["tom"], { caixa: string; icone: string }> = {
  acao: { caixa: "border-marca-500 bg-marca-50", icone: "→" },
  alerta: { caixa: "border-amber-500 bg-amber-50", icone: "!" },
  espera: { caixa: "border-sky-200 bg-sky-50", icone: "…" },
  feito: { caixa: "border-green-200 bg-green-50", icone: "✓" },
};

/**
 * Abas da tela do atendimento + cartão "Próximo passo". Todo o conteúdo já vem do servidor;
 * trocar de aba só mostra/esconde (formulários abertos não perdem o que foi digitado).
 */
/** Abre o menu "Mudar etapa" do cabeçalho, se existir. Devolve true quando abriu. */
function abrirEtapa(): boolean {
  const menu = document.getElementById("mudar-etapa") as HTMLDetailsElement | null;
  if (!menu) return false;
  menu.open = true;
  menu.scrollIntoView({ block: "nearest", behavior: "smooth" });
  menu.querySelector("input")?.focus({ preventScroll: true });
  return true;
}

export function AbasAtendimento({ abas, inicial, passo }: { abas: DefAba[]; inicial?: string; passo: ProximoPasso | null }) {
  const [atual, setAtual] = useState<Aba>(abas.find((a) => a.id === inicial)?.id ?? abas[0].id);

  function ir(id: Aba) {
    setAtual(id);
    const url = new URL(window.location.href);
    if (id === abas[0].id) url.searchParams.delete("aba");
    else url.searchParams.set("aba", id);
    window.history.replaceState(window.history.state, "", url);
    document.getElementById("abas-atendimento")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  const tom = passo ? TONS[passo.tom] : null;

  return (
    <>
      {passo && tom && (
        <section aria-label="Próximo passo" className={`mb-4 flex flex-col gap-3 rounded-xl border-2 p-4 sm:flex-row sm:items-center sm:justify-between ${tom.caixa}`}>
          <div className="flex items-start gap-3">
            <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold">{tom.icone}</span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Próximo passo</p>
              <p className="font-semibold">{passo.titulo}</p>
              {passo.detalhe && <p className="text-sm text-slate-600">{passo.detalhe}</p>}
            </div>
          </div>
          {passo.rotulo && (passo.href ? (
            <Link href={passo.href} className="inline-flex min-h-11 items-center justify-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white hover:bg-marca-700">
              {passo.rotulo}
            </Link>
          ) : passo.aba ? (
            <button type="button" onClick={() => (passo.etapa && abrirEtapa()) || ir(passo.aba!)} className="inline-flex min-h-11 items-center justify-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white hover:bg-marca-700">
              {passo.rotulo}
            </button>
          ) : null)}
        </section>
      )}

      <div
        id="abas-atendimento"
        role="tablist"
        aria-label="Seções do atendimento"
        className="sticky top-[61px] z-10 -mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/95 px-4 backdrop-blur md:top-0 md:-mx-8 md:px-8"
      >
        {abas.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            id={`aba-${a.id}`}
            aria-selected={atual === a.id}
            aria-controls={`painel-${a.id}`}
            onClick={() => ir(a.id)}
            className="flex min-h-12 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-semibold text-slate-500 hover:text-slate-800 aria-selected:border-marca-600 aria-selected:text-marca-700"
          >
            {a.rotulo}
            {a.contador !== undefined && a.contador !== 0 && (
              <span className="rounded-full bg-slate-200 px-1.5 text-xs font-semibold text-slate-700">{a.contador}</span>
            )}
          </button>
        ))}
      </div>

      {abas.map((a) => (
        <div key={a.id} role="tabpanel" id={`painel-${a.id}`} aria-labelledby={`aba-${a.id}`} hidden={atual !== a.id}>
          {a.conteudo}
        </div>
      ))}
    </>
  );
}
