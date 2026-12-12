"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react";

export type AssinaturaHandle = { vazia: () => boolean; paraBlob: () => Promise<Blob | null>; limpar: () => void };

/** Prepara o canvas na resolução da tela (nítido em celular) com o traço da caneta. */
function prepararCanvas(c: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  const r = c.getBoundingClientRect();
  c.width = Math.max(1, r.width * dpr);
  c.height = Math.max(1, r.height * dpr);
  const ctx = c.getContext("2d")!;
  ctx.scale(dpr, dpr);
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0f172a";
}

/** Eventos de desenho com dedo/caneta/mouse sobre um canvas. */
function useTraco(canvas: RefObject<HTMLCanvasElement | null>, aoTracar: () => void) {
  const desenhando = useRef(false);
  const ponto = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      desenhando.current = true;
      const ctx = canvas.current!.getContext("2d")!;
      const [x, y] = ponto(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.1, y + 0.1);
      ctx.stroke();
      aoTracar();
    },
    onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!desenhando.current) return;
      const ctx = canvas.current!.getContext("2d")!;
      const [x, y] = ponto(e);
      ctx.lineTo(x, y);
      ctx.stroke();
    },
    onPointerUp: () => { desenhando.current = false; },
    onPointerCancel: () => { desenhando.current = false; },
  };
}

/** Retângulo com traços (ignora o espaço vazio em volta da assinatura). */
function areaDesenhada(c: HTMLCanvasElement) {
  const { data, width, height } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w: width, h: height };
  const m = 12;
  const x = Math.max(0, x0 - m), y = Math.max(0, y0 - m);
  return { x, y, w: Math.min(width, x1 + m) - x, h: Math.min(height, y1 + m) - y };
}

/** Copia a assinatura de um canvas para outro, recortada, centralizada e sem distorcer. */
function copiarAssinatura(de: HTMLCanvasElement, para: HTMLCanvasElement) {
  const r = areaDesenhada(de);
  const ctx = para.getContext("2d")!;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, para.width, para.height);
  const escala = Math.min((para.width * 0.92) / r.w, (para.height * 0.88) / r.h);
  const w = r.w * escala, h = r.h * escala;
  ctx.drawImage(de, r.x, r.y, r.w, r.h, (para.width - w) / 2, (para.height - h) / 2, w, h);
  ctx.restore();
}

/** Área de assinatura ocupando a tela inteira (celular deitado, quando o aparelho permite). */
function AssinaturaTelaCheia({ onPronto, onFechar }: { onPronto: (c: HTMLCanvasElement) => void; onFechar: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [vazia, setVazia] = useState(true);
  const vaziaRef = useRef(true);
  const traco = useTraco(canvas, () => { vaziaRef.current = false; setVazia(false); });

  // Ao girar o celular antes de assinar, refaz a área no novo tamanho.
  useEffect(() => {
    const ajustar = () => { if (vaziaRef.current) prepararCanvas(canvas.current!); };
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, []);

  useEffect(() => {
    const el = caixa.current!;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Tela cheia e orientação deitada funcionam em parte dos aparelhos (Android); nos demais a área já ocupa a tela.
    (async () => {
      try {
        await el.requestFullscreen?.({ navigationUI: "hide" });
        await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
      } catch { /* segue sem tela cheia */ }
      prepararCanvas(canvas.current!);
    })();
    prepararCanvas(canvas.current!);
    return () => {
      document.body.style.overflow = anterior;
      try { screen.orientation.unlock?.(); } catch { /* sem suporte */ }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  const limpar = () => {
    const c = canvas.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    vaziaRef.current = true;
    setVazia(true);
  };

  return (
    <div ref={caixa} role="dialog" aria-modal="true" aria-label="Assinatura em tela cheia"
      className="fixed inset-0 z-50 flex flex-col bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <p className="mb-2 text-center text-sm text-slate-600">Assine com o dedo na área abaixo. Se preferir, gire o celular.</p>
      <div className="relative flex-1 rounded-xl border-2 border-dashed border-slate-300 bg-[#fff]">
        <canvas ref={canvas} aria-label="Área para assinatura do cliente" className="absolute inset-0 h-full w-full touch-none" {...traco} />
        {vazia && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-lg text-slate-400">Assine aqui</p>
        )}
        <span aria-hidden className="pointer-events-none absolute inset-x-8 bottom-[22%] border-b border-slate-300" />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" onClick={onFechar}
          className="botao-3d botao-3d-claro min-h-12 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700">
          Cancelar
        </button>
        <button type="button" onClick={limpar}
          className="botao-3d botao-3d-claro min-h-12 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700">
          Limpar
        </button>
        <button type="button" disabled={vazia} onClick={() => onPronto(canvas.current!)}
          className="botao-3d botao-3d-primario min-h-12 rounded-lg bg-marca-600 text-sm font-semibold text-white disabled:opacity-50">
          Pronto
        </button>
      </div>
    </div>
  );
}

/** Campo de assinatura com dedo/caneta/mouse, com opção de assinar em tela cheia. */
export function CampoAssinatura({ ref }: { ref: Ref<AssinaturaHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [vazia, setVazia] = useState(true);
  const [telaCheia, setTelaCheia] = useState(false);
  const traco = useTraco(canvas, () => setVazia(false));

  useEffect(() => { prepararCanvas(canvas.current!); }, []);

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
        <canvas ref={canvas} aria-label="Área para assinatura do cliente" className="block h-44 w-full touch-none sm:h-52" {...traco} />
        {vazia && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            Assine aqui
          </p>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => setTelaCheia(true)}
          className="botao-3d botao-3d-claro inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800">
          <span aria-hidden>⤢</span> Assinar em tela cheia
        </button>
        <button type="button" onClick={limpar} disabled={vazia}
          className="botao-3d botao-3d-claro inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">
          Limpar
        </button>
      </div>
      {telaCheia && (
        <AssinaturaTelaCheia
          onFechar={() => setTelaCheia(false)}
          onPronto={(grande) => {
            copiarAssinatura(grande, canvas.current!);
            setVazia(false);
            setTelaCheia(false);
          }}
        />
      )}
    </div>
  );
}
