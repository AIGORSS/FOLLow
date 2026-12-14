"use client";
import { useState, useTransition } from "react";
import { Alerta } from "@/components/ui";
import { responderAgendamento } from "./actions";

export function RespostaAgendamento({ token, confirmado, pedido = false }: { token: string; confirmado: boolean; pedido?: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [desmarcando, setDesmarcando] = useState(false);

  const responder = (confirmar: boolean) =>
    iniciar(async () => {
      setErro(null);
      const r = await responderAgendamento(token, confirmar);
      if (r.erro) setErro(r.erro);
    });

  return (
    <div className="flex flex-col gap-3">
      {erro && <Alerta>{erro}</Alerta>}
      {!confirmado && !pedido && (
        <button type="button" disabled={pendente} onClick={() => responder(true)}
          className="min-h-14 rounded-lg bg-[#16a34a] px-4 text-base font-semibold text-white hover:bg-[#15803d] disabled:opacity-60">
          {pendente ? "Enviando…" : "✓ Confirmar horário"}
        </button>
      )}
      {desmarcando ? (
        <div className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm">{pedido ? "Desistir deste pedido? O horário fica livre para outra pessoa." : "Desmarcar este horário? A oficina será avisada."}</p>
          <div className="flex gap-2">
            <button type="button" disabled={pendente} onClick={() => responder(false)}
              className="min-h-11 flex-1 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800">
              {pedido ? "Sim, desistir" : "Sim, desmarcar"}
            </button>
            <button type="button" onClick={() => setDesmarcando(false)} className="botao-3d botao-3d-claro min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold">
              Voltar
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setDesmarcando(true)} className="text-sm font-medium text-slate-600 underline">
          {pedido ? "Desistir do pedido" : "Não vou conseguir ir"}
        </button>
      )}
    </div>
  );
}
