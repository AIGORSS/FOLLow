"use client";
import type { Avaria } from "@/lib/tipos";
import { corAvaria } from "@/lib/checklist";

/** Silhueta do carro vista de cima. Clique para marcar avaria (modo edição). */
export function MapaCarro({
  avarias, onMarcar, destaque, className, referencia = [],
}: {
  avarias: Avaria[];
  /** Avarias de outro check-list (ex.: a entrada, vista na saída), em cinza e sem número. */
  referencia?: Avaria[];
  onMarcar?: (x: number, y: number) => void;
  destaque?: number | null;
  className?: string;
}) {
  return (
    <div className={className}>
      <svg
        viewBox="0 0 200 400"
        role={onMarcar ? "button" : "img"}
        aria-label={onMarcar ? "Toque no carro para marcar uma avaria" : "Mapa de avarias do veículo"}
        className={`mx-auto block h-auto w-full max-w-[260px] touch-manipulation select-none ${onMarcar ? "cursor-crosshair" : ""}`}
        onClick={(e) => {
          if (!onMarcar) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * 100;
          const y = ((e.clientY - r.top) / r.height) * 100;
          onMarcar(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
        }}
      >
        <text x="100" y="12" textAnchor="middle" fontSize="10" fill="#64748b">FRENTE</text>
        <text x="100" y="396" textAnchor="middle" fontSize="10" fill="#64748b">TRASEIRA</text>
        <text x="8" y="200" fontSize="10" fill="#64748b" transform="rotate(-90 8 200)" textAnchor="middle">ESQUERDA</text>
        <text x="192" y="200" fontSize="10" fill="#64748b" transform="rotate(90 192 200)" textAnchor="middle">DIREITA</text>
        {/* rodas */}
        {[[30, 80], [158, 80], [30, 290], [158, 290]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="12" height="44" rx="4" fill="#334155" />
        ))}
        {/* carroceria */}
        <rect x="40" y="22" width="120" height="356" rx="48" fill="#f8fafc" stroke="#334155" strokeWidth="3" />
        {/* capô e porta-malas */}
        <path d="M58 40 Q100 26 142 40 L142 110 L58 110 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
        <path d="M58 330 L142 330 L142 352 Q100 368 58 352 Z" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
        {/* para-brisa, teto, vidro traseiro */}
        <path d="M54 118 L146 118 L136 160 L64 160 Z" fill="#bae6fd" stroke="#64748b" strokeWidth="1.5" />
        <rect x="64" y="164" width="72" height="110" rx="6" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.5" />
        <path d="M64 278 L136 278 L144 318 L56 318 Z" fill="#bae6fd" stroke="#64748b" strokeWidth="1.5" />
        {/* portas */}
        <line x1="44" y1="200" x2="58" y2="200" stroke="#94a3b8" strokeWidth="1.5" />
        <line x1="142" y1="200" x2="156" y2="200" stroke="#94a3b8" strokeWidth="1.5" />
        {/* retrovisores */}
        <rect x="26" y="128" width="16" height="8" rx="3" fill="#334155" />
        <rect x="158" y="128" width="16" height="8" rx="3" fill="#334155" />
        {referencia.map((a, i) => (
          <circle key={`r${i}`} cx={a.x * 2} cy={a.y * 4} r="7" fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="3 2" />
        ))}
        {avarias.map((a, i) => (
          <g key={i} transform={`translate(${a.x * 2} ${a.y * 4})`}>
            <circle r={destaque === i ? 11 : 9} fill={corAvaria[a.tipo] ?? "#6366f1"} stroke="#fff" strokeWidth="2"
              strokeDasharray={a.preexistente ? "3 2" : undefined} opacity={a.preexistente ? 0.7 : 1} />
            <text y="4" textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">{i + 1}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}
