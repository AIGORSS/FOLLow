"use client";
import { useState, useTransition } from "react";
import { Alerta } from "@/components/ui";
import { responderPesquisa } from "./actions";

const cor = (n: number, escolhida: boolean) =>
  escolhida
    ? n >= 9 ? "bg-[#16a34a] text-white border-[#16a34a]" : n >= 7 ? "bg-amber-500 text-white border-amber-500" : "bg-red-600 text-white border-red-600"
    : "bg-white text-slate-800 border-slate-300 hover:bg-slate-50";

export function Avaliacao({ token, oficina }: { token: string; oficina: string }) {
  const [nota, setNota] = useState<number | null>(null);
  const [comentario, setComentario] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviada, setEnviada] = useState(false);
  const [pendente, iniciar] = useTransition();

  if (enviada) {
    return <p className="text-base font-medium text-green-800">Obrigado pela avaliação! Ela ajuda a {oficina} a melhorar.</p>;
  }
  return (
    <div className="flex flex-col gap-4">
      <fieldset>
        <legend className="mb-2 text-sm text-slate-700">De 0 a 10, quanto você recomendaria a {oficina} a um amigo?</legend>
        <div role="radiogroup" aria-label="Nota" className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
          {Array.from({ length: 11 }, (_, n) => (
            <button key={n} type="button" role="radio" aria-checked={nota === n} aria-label={`Nota ${n}`} onClick={() => setNota(n)}
              className={`min-h-11 rounded-lg border text-base font-bold tabular-nums ${cor(n, nota === n)}`}>
              {n}
            </button>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-500"><span>Nada provável</span><span>Com certeza</span></div>
      </fieldset>
      {nota != null && (
        <>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            {nota >= 9 ? "O que você mais gostou? (opcional)" : "O que podemos melhorar? (opcional)"}
            <textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={3} maxLength={1000}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal focus:outline-none focus:ring-2 focus:ring-marca-500" />
          </label>
          {erro && <Alerta>{erro}</Alerta>}
          <button type="button" disabled={pendente}
            onClick={() => iniciar(async () => {
              setErro(null);
              const r = await responderPesquisa(token, nota, comentario);
              if (r.erro) setErro(r.erro); else setEnviada(true);
            })}
            className="min-h-12 botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 text-base font-semibold text-white hover:bg-marca-700 disabled:opacity-60">
            {pendente ? "Enviando…" : "Enviar avaliação"}
          </button>
        </>
      )}
    </div>
  );
}
