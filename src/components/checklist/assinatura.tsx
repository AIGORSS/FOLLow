"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

export type AssinaturaHandle = { vazia: () => boolean; paraBlob: () => Promise<Blob | null>; limpar: () => void };

/** Campo de assinatura com dedo/caneta/mouse. */
export function CampoAssinatura({ ref }: { ref: Ref<AssinaturaHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const [vazia, setVazia] = useState(true);

  useEffect(() => {
    const c = canvas.current!;
    const dpr = window.devicePixelRatio || 1;
    const r = c.getBoundingClientRect();
    c.width = r.width * dpr;
    c.height = r.height * dpr;
    const ctx = c.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f172a";
  }, []);

  const ponto = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const limpar = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setVazia(true);
  };

  useImperativeHandle(ref, () => ({
    vazia: () => vazia,
    limpar,
    paraBlob: () => new Promise((res) => canvas.current!.toBlob(res, "image/png")),
  }));

  return (
    <div>
      <div className="relative rounded-lg border-2 border-dashed border-slate-300 bg-[#fff]">
        <canvas
          ref={canvas}
          aria-label="Área para assinatura do cliente"
          className="block h-44 w-full touch-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            desenhando.current = true;
            const ctx = canvas.current!.getContext("2d")!;
            const [x, y] = ponto(e);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 0.1, y + 0.1);
            ctx.stroke();
            setVazia(false);
          }}
          onPointerMove={(e) => {
            if (!desenhando.current) return;
            const ctx = canvas.current!.getContext("2d")!;
            const [x, y] = ponto(e);
            ctx.lineTo(x, y);
            ctx.stroke();
          }}
          onPointerUp={() => { desenhando.current = false; }}
          onPointerCancel={() => { desenhando.current = false; }}
        />
        {vazia && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            Assine aqui
          </p>
        )}
      </div>
      <button type="button" onClick={limpar} className="mt-2 text-sm font-medium text-slate-600 hover:underline">
        Limpar assinatura
      </button>
    </div>
  );
}
