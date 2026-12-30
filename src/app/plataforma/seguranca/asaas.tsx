"use client";

import { useState, useTransition } from "react";
import { ligarWebhookAsaas } from "./actions";

export function BotaoWebhookAsaas() {
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<{ ok: boolean; texto: string } | null>(null);
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <button type="button" disabled={pendente} onClick={() => iniciar(async () => setR(await ligarWebhookAsaas()))}
        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">
        {pendente ? "Ligando…" : "Ligar aviso de pagamentos no Asaas"}
      </button>
      {r && <p role="status" className={`mt-1 text-xs ${r.ok ? "text-green-700" : "text-red-700"}`}>{r.texto}</p>}
    </div>
  );
}
