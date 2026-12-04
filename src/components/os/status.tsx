"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { destinosStatus } from "@/lib/os";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";
import { Botao } from "@/components/ui";
import { mudarStatus } from "@/app/(app)/atendimentos/os-actions";
import { avisar } from "@/components/toast";

/** Seletor de status com comentário opcional (vai para a linha do tempo). */
export function MudarStatus({
  atendimentoId, status, editor, compacto = false,
}: { atendimentoId: string; status: StatusAtendimento; editor: boolean; compacto?: boolean }) {
  const router = useRouter();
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

  if (compacto) {
    return (
      <div>
        <select
          aria-label="Mover para"
          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
          value=""
          disabled={pendente}
          onChange={(e) => e.target.value && confirmar(e.target.value as StatusAtendimento)}
        >
          <option value="">{pendente ? "Movendo…" : "Mover para…"}</option>
          {destinos.map((s) => <option key={s} value={s}>{NOMES_STATUS[s]}</option>)}
        </select>
        {erro && <p className="mt-1 text-xs text-red-700">{erro}</p>}
      </div>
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
