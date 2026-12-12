"use client";
import type { Avaria, VistaCarro } from "@/lib/tipos";
import { corAvaria, vistaDe } from "@/lib/checklist";
import { DesenhoVista, TAMANHO_VISTA } from "./vistas-carro";

/** Desenho do carro numa vista. Clique para marcar avaria (modo edição); a numeração é a da lista completa. */
export function MapaCarro({
  avarias, onMarcar, destaque, className, referencia = [], vista = "cima",
}: {
  avarias: Avaria[];
  /** Avarias de outro check-list (ex.: a entrada, vista na saída), em cinza e sem número. */
  referencia?: Avaria[];
  onMarcar?: (x: number, y: number) => void;
  destaque?: number | null;
  className?: string;
  vista?: VistaCarro;
}) {
  const { w, h } = TAMANHO_VISTA[vista];
  const deitada = w > h;
  // Nas laterais o desenho é mais largo (fica menor na tela): marcadores maiores para continuarem legíveis.
  const escala = deitada ? 1.6 : 1;
  const nome = { cima: "de cima", frente: "pela frente", traseira: "por trás", esquerda: "pelo lado esquerdo", direita: "pelo lado direito" }[vista];
  return (
    <div className={className}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role={onMarcar ? "button" : "img"}
        aria-label={onMarcar ? `Carro visto ${nome}: toque para marcar uma avaria` : `Avarias do veículo, visto ${nome}`}
        className={`mx-auto block h-auto w-full touch-manipulation select-none ${deitada ? "max-w-[520px]" : vista === "cima" ? "max-w-[260px]" : "max-w-[360px]"} ${onMarcar ? "cursor-crosshair" : ""}`}
        onClick={(e) => {
          if (!onMarcar) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * 100;
          const y = ((e.clientY - r.top) / r.height) * 100;
          onMarcar(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
        }}
      >
        <DesenhoVista vista={vista} />
        {referencia.filter((a) => vistaDe(a) === vista).map((a, i) => (
          <circle key={`r${i}`} cx={(a.x * w) / 100} cy={(a.y * h) / 100} r={7 * escala} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="3 2" />
        ))}
        {avarias.map((a, i) => vistaDe(a) !== vista ? null : (
          <g key={i} transform={`translate(${(a.x * w) / 100} ${(a.y * h) / 100})`}>
            <circle r={(destaque === i ? 11 : 9) * escala} fill={corAvaria[a.tipo] ?? "#6366f1"} stroke="#fff" strokeWidth={2 * escala}
              strokeDasharray={a.preexistente ? "3 2" : undefined} opacity={a.preexistente ? 0.7 : 1} />
            <text y={4 * escala} textAnchor="middle" fontSize={10 * escala} fontWeight="700" fill="#fff">{i + 1}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
