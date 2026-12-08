"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { destinosStatus } from "@/lib/os";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";
import { Botao } from "@/components/ui";
import { mudarStatus } from "@/app/(app)/atendimentos/os-actions";
import { avisar } from "@/components/toast";
import { manterNaTela } from "@/components/mais-acoes";

/** Seletor de status com comentário opcional (vai para a linha do tempo). */
export function MudarStatus({
  atendimentoId, status, editor, compacto = false, menu = false,
}: { atendimentoId: string; status: StatusAtendimento; editor: boolean; compacto?: boolean; menu?: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!menu) return;
    const fechar = (e: Event) => {
      const el = ref.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", fechar);
    document.addEventListener("keydown", fechar);
    return () => { document.removeEventListener("pointerdown", fechar); document.removeEventListener("keydown", fechar); };
  }, [menu]);
  const destinos = destinosStatus(status, editor);
  const [destino, setDestino] = useState<StatusAtendimento | "">("");
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  if (destinos.length === 0) return null;

  function confirmar(novo: StatusAtendimento) {
    if (novo === "cancelado" && !confirm("Cancelar este atendimento?")) return;
    setErro(null);
    iniciar(async () => {
      const r = await mudarStatus(atendimentoId, novo, comentario);
      if (r.erro) setErro(r.erro);
      else { setDestino(""); setComentario(""); avisar(`Movido para ${NOMES_STATUS[novo]}.`); }
      router.refresh();
    });
  }

  if (menu) {
    // Botão "Mudar etapa" no cabeçalho do atendimento: abre a lista de destinos com comentário opcional.
    return (
      <details ref={ref} id="mudar-etapa" className="relative" onToggle={manterNaTela}>
        <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 [&::-webkit-details-marker]:hidden">
          {pendente ? "Salvando…" : <>Mudar etapa <span aria-hidden>▾</span></>}
        </summary>
        <div className="absolute right-0 z-20 mt-1 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
          <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor={`coment-${atendimentoId}`}>Comentário (opcional, o cliente vê)</label>
          <input
            id={`coment-${atendimentoId}`}
            maxLength={500}
            className="mb-2 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm"
            value={comentario}
            onChange={(e) => setComentario(e.target.value)}
          />
          <p className="mb-1 text-xs font-medium text-slate-500">Mover para</p>
          <ul className="flex flex-col gap-0.5">
            {destinos.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => { if (ref.current) ref.current.open = false; confirmar(s); }}
                  className={`flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm hover:bg-slate-100 disabled:opacity-60 ${s === "cancelado" ? "text-red-700 hover:bg-red-50" : ""}`}
                >
                  {NOMES_STATUS[s]}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {erro && <p className="absolute right-0 mt-1 w-72 text-right text-xs text-red-700">{erro}</p>}
      </details>
    );
  }

  if (compacto) {
    // Menu "⋯" que abre dentro do próprio cartão (não é cortado pela rolagem das colunas).
    return (
      <details className="group/mover">
        <summary
          aria-label="Mover para"
          className="flex min-h-9 cursor-pointer list-none items-center justify-center gap-1 rounded-md text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 [&::-webkit-details-marker]:hidden"
        >
          {pendente ? "Movendo…" : <>Mover <span aria-hidden className="text-base leading-none">⋯</span></>}
        </summary>
        <ul className="mt-1 flex flex-col gap-0.5 border-t border-slate-100 pt-1">
          {destinos.map((s) => (
            <li key={s}>
              <button
                type="button"
                disabled={pendente}
                onClick={(e) => { e.currentTarget.closest("details")?.removeAttribute("open"); confirmar(s); }}
                className="flex min-h-9 w-full items-center rounded-md px-2 text-left text-sm hover:bg-slate-100 disabled:opacity-60"
              >
                {NOMES_STATUS[s]}
              </button>
            </li>
          ))}
        </ul>
        {erro && <p className="mt-1 text-xs text-red-700">{erro}</p>}
      </details>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          aria-label="Novo status"
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-64"
          value={destino}
          onChange={(e) => setDestino(e.target.value as StatusAtendimento)}
        >
          <option value="">Mudar status para…</option>
          {destinos.map((s) => <option key={s} value={s}>{NOMES_STATUS[s]}</option>)}
        </select>
        {destino && (
          <>
            <input
              aria-label="Comentário (opcional)"
              placeholder="Comentário (opcional, o cliente vê)"
              maxLength={500}
              className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 text-base sm:text-sm"
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
            />
            <Botao disabled={pendente} onClick={() => confirmar(destino)}>{pendente ? "Salvando…" : "Confirmar"}</Botao>
          </>
        )}
      </div>
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}
