import Link from "next/link";
import { moeda } from "@/lib/orcamento";
import { PERIODOS, diaCurto } from "@/lib/relatorios";

type Dia = { dia: string; entradas: number; saidas: number; acumulado: number };

export type Indicador = {
  rotulo: string;
  valor: string;
  detalhe?: string;
  /** % contra o período anterior; null quando não há base. */
  variacao?: number | null;
  /** Para saídas: cair é bom. */
  menorMelhor?: boolean;
  href?: string;
  tom?: "alerta" | "bom";
};

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Topo do Financeiro: resultado do período, margem, gráfico diário e indicadores. */
export function PainelCaixa({
  periodo, intervaloTexto, resultado, variacaoResultado, margem, dias, indicadores,
}: {
  periodo: string;
  intervaloTexto: string;
  resultado: number;
  variacaoResultado: number | null;
  margem: number | null;
  dias: Dia[];
  indicadores: Indicador[];
}) {
  const negativo = resultado < 0;
  return (
    <section aria-labelledby="financeiro-titulo" className="cockpit mb-8 rounded-2xl p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 id="financeiro-titulo" className="text-2xl font-semibold tracking-tight sm:text-3xl">Financeiro</h1>
          <p className="mt-1 text-sm text-sky-100/75">Caixa de {intervaloTexto}</p>
        </div>
        <Link
          href="/financeiro/nova"
          className="botao-3d botao-3d-primario inline-flex min-h-11 items-center rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
        >
          Nova despesa
        </Link>
      </div>

      <nav aria-label="Período" className="-mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {PERIODOS.map((o) => (
          <Link
            key={o.chave}
            href={`/financeiro?periodo=${o.chave}`}
            aria-current={o.chave === periodo ? "page" : undefined}
            className={cx(
              "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300",
              o.chave === periodo ? "border-sky-300/80 bg-sky-400/20 font-medium text-white" : "border-white/10 bg-white/5 text-sky-50/85 hover:bg-white/10",
            )}
          >
            {o.rotulo}
          </Link>
        ))}
      </nav>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
        <div className="flex items-center gap-5">
          <Margem pct={margem} />
          <div className="min-w-0">
            <p className="text-sm text-sky-100/75">Resultado do período</p>
            <p
              className="mt-1 whitespace-nowrap text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl"
              style={{ color: negativo ? "#fca5a5" : "#86efac", textShadow: `0 0 22px ${negativo ? "rgb(248 113 113 / 0.55)" : "rgb(74 222 128 / 0.5)"}` }}
            >
              {moeda(resultado)}
            </p>
            <Variacao valor={variacaoResultado} />
          </div>
        </div>
        <Grafico dias={dias} />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
        {indicadores.map((i) => {
          const conteudo = (
            <>
              <span className="block text-[0.8125rem] leading-tight text-sky-100/75">{i.rotulo}</span>
              <span>
                <span
                  className={cx("cockpit-numero mt-2 block whitespace-nowrap text-lg font-semibold tabular-nums tracking-tight min-[400px]:text-xl sm:text-2xl xl:text-lg 2xl:text-2xl",
                    i.tom === "alerta" ? "text-red-300" : i.tom === "bom" ? "text-green-300" : "text-white")}
                >
                  {i.valor}
                </span>
                {i.variacao !== undefined && <Variacao valor={i.variacao} menorMelhor={i.menorMelhor} curta />}
                {i.detalhe && <span className="mt-0.5 block text-xs text-sky-100/65">{i.detalhe}</span>}
              </span>
            </>
          );
          const classe = "cockpit-placa flex flex-col justify-between rounded-xl px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300";
          return i.href ? (
            <Link key={i.rotulo} href={i.href} className={classe} data-alerta={i.tom === "alerta" || undefined}>{conteudo}</Link>
          ) : (
            <div key={i.rotulo} className={classe}>{conteudo}</div>
          );
        })}
      </div>
    </section>
  );
}

function Variacao({ valor, menorMelhor = false, curta = false }: { valor: number | null | undefined; menorMelhor?: boolean; curta?: boolean }) {
  if (valor == null) return <span className="mt-0.5 block text-xs text-sky-100/55">{curta ? "sem base anterior" : "sem período anterior para comparar"}</span>;
  const bom = valor !== 0 && (valor > 0) !== menorMelhor;
  return (
    <span className={cx("mt-0.5 block text-xs font-medium", valor === 0 ? "text-sky-100/65" : bom ? "text-green-300" : "text-red-300")}>
      <span aria-hidden>{valor > 0 ? "▲" : valor < 0 ? "▼" : "="}</span> {Math.abs(valor)}%
      <span className="font-normal text-sky-100/60"> {curta ? "vs. anterior" : "vs. período anterior"}</span>
    </span>
  );
}

/** Anel com a margem (resultado ÷ entradas). */
function Margem({ pct }: { pct: number | null }) {
  const r = 34, c = 2 * Math.PI * r;
  const v = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  const cor = pct == null ? "#64748b" : pct < 0 ? "#f87171" : pct < 15 ? "#fbbf24" : "#4ade80";
  return (
    <div className="relative h-24 w-24 shrink-0" role="img" aria-label={pct == null ? "Margem: sem entradas no período" : `Margem de ${pct}%`}>
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="7" />
        <circle
          cx="40" cy="40" r={r} fill="none" stroke={cor} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`}
          style={{ filter: `drop-shadow(0 0 4px ${cor})` }}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-semibold tabular-nums">{pct == null ? "—" : `${pct}%`}</span>
        <span className="text-[0.6875rem] text-sky-100/70">margem</span>
      </span>
    </div>
  );
}

/** Colunas de entradas (para cima) e saídas (para baixo) por dia, com a linha do saldo acumulado. */
function Grafico({ dias }: { dias: Dia[] }) {
  const L = 600, A = 180, meio = 104, alto = 84, baixo = 56;
  const temMovimento = dias.some((d) => d.entradas || d.saidas);
  if (!temMovimento) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-white/15 text-sm text-sky-100/70">
        Nenhum movimento no período.
      </div>
    );
  }
  const maxE = Math.max(1, ...dias.map((d) => d.entradas));
  const maxS = Math.max(1, ...dias.map((d) => d.saidas));
  const maxBarra = Math.max(maxE, maxS);
  const passo = L / dias.length;
  const larg = Math.max(1.5, Math.min(18, passo * 0.62));
  const acum = dias.map((d) => d.acumulado);
  const minA = Math.min(0, ...acum), maxA = Math.max(0, ...acum);
  const faixa = maxA - minA || 1;
  const yA = (v: number) => 14 + (1 - (v - minA) / faixa) * (A - 28);
  const pontos = dias.map((d, i) => `${(i + 0.5) * passo},${yA(d.acumulado)}`);
  const linha = `M${pontos.join(" L")}`;
  const area = `${linha} L${(dias.length - 0.5) * passo},${A} L${0.5 * passo},${A} Z`;
  const final = dias[dias.length - 1];
  const rotulos = [0, Math.floor((dias.length - 1) / 2), dias.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  const totalE = dias.reduce((s, d) => s + d.entradas, 0);
  const totalS = dias.reduce((s, d) => s + d.saidas, 0);

  return (
    <figure className="min-w-0">
      <svg
        viewBox={`0 0 ${L} ${A + 18}`} className="h-auto w-full overflow-visible" role="img"
        aria-label={`Caixa por dia: entraram ${moeda(totalE)}, saíram ${moeda(totalS)}, saldo acumulado ${moeda(final.acumulado)}. Detalhe na tabela Fluxo de caixa.`}
      >
        <defs>
          <linearGradient id="fin-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#60a5fa" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="fin-entrada" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="100%" stopColor="#0891b2" stopOpacity="0.6" />
          </linearGradient>
          <linearGradient id="fin-saida" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e11d48" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#fb7185" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={L} y1={A * f} y2={A * f} stroke="rgb(148 163 184 / 0.12)" strokeDasharray="2 6" />
        ))}
        <path d={area} fill="url(#fin-area)" />

        {dias.map((d, i) => {
          const x = (i + 0.5) * passo - larg / 2;
          const hE = (d.entradas / maxBarra) * alto;
          const hS = (d.saidas / maxBarra) * baixo;
          return (
            <g key={d.dia}>
              <title>{`${diaCurto(d.dia)}: entrou ${moeda(d.entradas)}, saiu ${moeda(d.saidas)}, acumulado ${moeda(d.acumulado)}`}</title>
              <rect x={i * passo} y="0" width={passo} height={A} fill="transparent" />
              {hE > 0 && <rect x={x} y={meio - hE} width={larg} height={hE} rx={Math.min(3, larg / 2)} fill="url(#fin-entrada)" className="cockpit-coluna" style={{ animationDelay: `${Math.min(i * 12, 500)}ms` }} />}
              {hS > 0 && <rect x={x} y={meio + 2} width={larg} height={hS} rx={Math.min(3, larg / 2)} fill="url(#fin-saida)" className="cockpit-coluna-baixo" style={{ animationDelay: `${Math.min(i * 12, 500)}ms` }} />}
            </g>
          );
        })}
        <line x1="0" x2={L} y1={meio + 1} y2={meio + 1} stroke="rgb(226 232 240 / 0.35)" />

        <path d={linha} fill="none" stroke="#93c5fd" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 6px #3b82f6)" }} />
        <circle cx={(dias.length - 0.5) * passo} cy={yA(final.acumulado)} r="4" fill="#dbeafe" style={{ filter: "drop-shadow(0 0 6px #60a5fa)" }} />

        {rotulos.map((i) => (
          <text key={i} x={(i + 0.5) * passo} y={A + 14} fill="rgb(224 242 254 / 0.6)" fontSize="11"
            textAnchor={i === 0 ? "start" : i === dias.length - 1 ? "end" : "middle"}>
            {diaCurto(dias[i].dia)}
          </text>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sky-100/75">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-sm bg-cyan-300" />Entradas</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-sm bg-rose-400" />Saídas</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-3 rounded bg-blue-300" />Saldo acumulado · {moeda(final.acumulado)}</span>
      </figcaption>
    </figure>
  );
}
