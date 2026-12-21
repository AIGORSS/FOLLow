"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { informarPix } from "./actions";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Pagar por Pix: QR Code, copia e cola e "já paguei". */
export function PagarPix({ token, codigo, qrSvg, valor, recebedor, informadoEm }: {
  token: string; codigo: string; qrSvg: string; valor: number; recebedor: string; informadoEm: string | null;
}) {
  const router = useRouter();
  const [copiado, setCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setErro("Não deu para copiar automaticamente: toque e segure no código abaixo para copiar.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        <div
          className="w-52 shrink-0 rounded-xl border border-slate-200 bg-[#fff] p-2 [&_svg]:h-auto [&_svg]:w-full"
          role="img"
          aria-label={`QR Code do Pix de ${moeda(valor)}`}
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Valor a pagar</p>
          <p className="text-3xl font-bold tabular-nums">{moeda(valor)}</p>
          <p className="mt-1 text-sm text-slate-600">Para: <strong>{recebedor}</strong></p>
          <p className="mt-2 text-sm text-slate-600">
            No celular, toque em <strong>Copiar código Pix</strong> e cole no app do seu banco (Pix › Copia e cola).
            No computador, aponte a câmera do celular para o QR Code.
          </p>
        </div>
      </div>
      <button type="button" onClick={copiar}
        className="botao-3d botao-3d-primario inline-flex min-h-12 items-center justify-center rounded-xl bg-marca-600 px-5 text-base font-semibold text-white hover:bg-marca-700">
        {copiado ? "Código copiado!" : "Copiar código Pix"}
      </button>
      <details className="text-sm">
        <summary className="cursor-pointer text-slate-600">Ver o código</summary>
        <p className="mt-2 select-all break-all rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-700">{codigo}</p>
      </details>
      {informadoEm ? (
        <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
          Você avisou a oficina do pagamento. Assim que ela conferir, o valor sai daqui.
        </p>
      ) : (
        <button type="button" disabled={pendente}
          onClick={() => iniciar(async () => {
            setErro(null);
            const r = await informarPix(token);
            if (r.erro) setErro(r.erro); else router.refresh();
          })}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          {pendente ? "Avisando…" : "Já paguei: avisar a oficina"}
        </button>
      )}
      {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}
