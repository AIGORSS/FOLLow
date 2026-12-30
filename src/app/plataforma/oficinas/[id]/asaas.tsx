"use client";

import { useActionState } from "react";
import { gerarCobrancaAsaas } from "./asaas-actions";
import type { EstadoForm } from "@/lib/tipos";

export function GerarCobrancaAsaas({ oficina }: { oficina: string }) {
  const [estado, enviar, pendente] = useActionState<EstadoForm, FormData>(gerarCobrancaAsaas, {});
  return (
    <form action={enviar} className="mt-2">
      <input type="hidden" name="oficina" value={oficina} />
      <button disabled={pendente} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-60">
        {pendente ? "Gerando…" : "Gerar link de pagamento"}
      </button>
      {estado.erro && <p role="alert" className="mt-1 text-xs text-red-700">{estado.erro}</p>}
      {estado.sucesso && <p className="mt-1 break-all text-xs text-green-700">{estado.sucesso}</p>}
    </form>
  );
}
