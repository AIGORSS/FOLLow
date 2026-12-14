import type { VistaCarro } from "@/lib/tipos";

/** Tamanho do desenho de cada vista (as avarias guardam x/y em % deste retângulo). */
export const TAMANHO_VISTA: Record<VistaCarro, { w: number; h: number }> = {
  cima: { w: 200, h: 400 },
  frente: { w: 200, h: 140 },
  traseira: { w: 200, h: 140 },
  esquerda: { w: 400, h: 160 },
  direita: { w: 400, h: 160 },
};

const LINHA = "#334155";
const DETALHE = "#94a3b8";
const VIDRO = "#bae6fd";
const LATARIA = "#f8fafc";
const ROTULO = "#64748b";

function Cima() {
  return (
    <>
      <text x="100" y="12" textAnchor="middle" fontSize="10" fill={ROTULO}>FRENTE</text>
      <text x="100" y="396" textAnchor="middle" fontSize="10" fill={ROTULO}>TRASEIRA</text>
      <text x="8" y="200" fontSize="10" fill={ROTULO} transform="rotate(-90 8 200)" textAnchor="middle">ESQUERDA</text>
      <text x="192" y="200" fontSize="10" fill={ROTULO} transform="rotate(90 192 200)" textAnchor="middle">DIREITA</text>
      {[[30, 80], [158, 80], [30, 290], [158, 290]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="12" height="44" rx="4" fill={LINHA} />
      ))}
      <rect x="40" y="22" width="120" height="356" rx="48" fill={LATARIA} stroke={LINHA} strokeWidth="3" />
      <path d="M58 40 Q100 26 142 40 L142 110 L58 110 Z" fill="#e2e8f0" stroke={DETALHE} strokeWidth="1.5" />
      <path d="M58 330 L142 330 L142 352 Q100 368 58 352 Z" fill="#e2e8f0" stroke={DETALHE} strokeWidth="1.5" />
      <path d="M54 118 L146 118 L136 160 L64 160 Z" fill={VIDRO} stroke={ROTULO} strokeWidth="1.5" />
      <rect x="64" y="164" width="72" height="110" rx="6" fill="#f1f5f9" stroke={DETALHE} strokeWidth="1.5" />
      <path d="M64 278 L136 278 L144 318 L56 318 Z" fill={VIDRO} stroke={ROTULO} strokeWidth="1.5" />
      <line x1="44" y1="200" x2="58" y2="200" stroke={DETALHE} strokeWidth="1.5" />
      <line x1="142" y1="200" x2="156" y2="200" stroke={DETALHE} strokeWidth="1.5" />
      <rect x="26" y="128" width="16" height="8" rx="3" fill={LINHA} />
      <rect x="158" y="128" width="16" height="8" rx="3" fill={LINHA} />
    </>
  );
}

/** Frente e traseira têm o mesmo contorno; mudam faróis/lanternas, grade e placa. */
function FrenteOuTraseira({ traseira }: { traseira: boolean }) {
  const luz = traseira ? "#fca5a5" : "#fde68a";
  return (
    <>
      <rect x="18" y="104" width="22" height="26" rx="4" fill={LINHA} />
      <rect x="160" y="104" width="22" height="26" rx="4" fill={LINHA} />
      <path d="M40 58 L54 16 Q100 6 146 16 L160 58 Z" fill={LATARIA} stroke={LINHA} strokeWidth="3" strokeLinejoin="round" />
      <rect x="12" y="56" width="176" height="60" rx="14" fill={LATARIA} stroke={LINHA} strokeWidth="3" />
      <path d="M52 54 L62 22 Q100 14 138 22 L148 54 Z" fill={VIDRO} stroke={ROTULO} strokeWidth="1.5" />
      <rect x="10" y="44" width="24" height="10" rx="3" fill={LINHA} />
      <rect x="166" y="44" width="24" height="10" rx="3" fill={LINHA} />
      <rect x="20" y="74" width="40" height="14" rx="5" fill={luz} stroke={DETALHE} strokeWidth="1.5" />
      <rect x="140" y="74" width="40" height="14" rx="5" fill={luz} stroke={DETALHE} strokeWidth="1.5" />
      {traseira ? (
        <rect x="82" y="74" width="36" height="12" rx="2" fill="#fff" stroke={DETALHE} strokeWidth="1.5" />
      ) : (
        <>
          <rect x="70" y="76" width="60" height="12" rx="3" fill={LINHA} opacity="0.8" />
          <rect x="82" y="99" width="36" height="10" rx="2" fill="#fff" stroke={DETALHE} strokeWidth="1.5" />
        </>
      )}
      <line x1="22" y1="95" x2="178" y2="95" stroke={DETALHE} strokeWidth="1.5" />
      {/* Na frente o lado direito do carro fica à esquerda de quem olha. */}
      <text x="22" y="138" fontSize="9" fill={ROTULO}>{traseira ? "ESQUERDA" : "DIREITA"}</text>
      <text x="178" y="138" fontSize="9" fill={ROTULO} textAnchor="end">{traseira ? "DIREITA" : "ESQUERDA"}</text>
    </>
  );
}

/** Lateral com a frente à esquerda (lado esquerdo do carro). A direita é o espelho. */
function Lateral() {
  return (
    <>
      <path
        d="M16 118 L16 86 Q18 72 52 68 L116 64 L150 28 Q158 20 176 20 L282 20 Q298 20 310 32 L346 64 L372 70 Q386 74 386 92 L386 118 Z"
        fill={LATARIA} stroke={LINHA} strokeWidth="3" strokeLinejoin="round"
      />
      <path d="M124 62 L154 32 Q160 28 172 28 L203 28 L203 62 Z" fill={VIDRO} stroke={ROTULO} strokeWidth="1.5" />
      <path d="M211 28 L280 28 Q292 28 300 36 L326 62 L211 62 Z" fill={VIDRO} stroke={ROTULO} strokeWidth="1.5" />
      <line x1="118" y1="64" x2="118" y2="118" stroke={DETALHE} strokeWidth="1.5" />
      <line x1="207" y1="24" x2="207" y2="118" stroke={DETALHE} strokeWidth="1.5" />
      <line x1="296" y1="62" x2="296" y2="118" stroke={DETALHE} strokeWidth="1.5" />
      <rect x="168" y="76" width="18" height="5" rx="2" fill={DETALHE} />
      <rect x="258" y="76" width="18" height="5" rx="2" fill={DETALHE} />
      <rect x="106" y="56" width="16" height="9" rx="3" fill={LINHA} />
      <rect x="16" y="78" width="14" height="10" rx="3" fill="#fde68a" stroke={DETALHE} />
      <rect x="374" y="78" width="12" height="12" rx="3" fill="#fca5a5" stroke={DETALHE} />
      {[85, 315].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="120" r="28" fill={LINHA} />
          <circle cx={cx} cy="120" r="12" fill={DETALHE} />
        </g>
      ))}
    </>
  );
}

/** Desenho de uma vista do carro, para o mapa de avarias e as fotos guiadas. */
export function DesenhoVista({ vista }: { vista: VistaCarro }) {
  if (vista === "cima") return <Cima />;
  if (vista === "frente" || vista === "traseira") return <FrenteOuTraseira traseira={vista === "traseira"} />;
  const direita = vista === "direita";
  return (
    <>
      <g transform={direita ? "translate(400 0) scale(-1 1)" : undefined}><Lateral /></g>
      <text x={direita ? 384 : 16} y="156" fontSize="10" fill={ROTULO} textAnchor={direita ? "end" : "start"}>FRENTE</text>
      <text x={direita ? 16 : 384} y="156" fontSize="10" fill={ROTULO} textAnchor={direita ? "start" : "end"}>TRASEIRA</text>
    </>
  );
}

/** Silhueta pequena (traço claro), usada dentro do quadro de foto ainda vazio. */
export function SilhuetaVista({ vista, className }: { vista: VistaCarro; className?: string }) {
  const { w, h } = TAMANHO_VISTA[vista];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden className={className}>
      <g opacity="0.45"><DesenhoVista vista={vista} /></g>
    </svg>
  );
}
