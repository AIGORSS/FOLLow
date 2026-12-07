import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Gráficos simples de uma série (uma cor, sem legenda: o título nomeia a série).
 * Barras em marca-600 (contraste ≥ 3:1 sobre branco); textos em tinta de texto.
 */

/** Colunas por dia, com dica ao passar o mouse e tabela para leitores de tela. */
export function Colunas({ dados, formatar, rotuloX, titulo }: {
  dados: { dia: string; valor: number }[];
  formatar: (v: number) => string;
  rotuloX: (dia: string) => string;
  titulo: string;
}) {
  const max = Math.max(...dados.map((d) => d.valor), 0);
  const marcas = new Set([0, Math.floor((dados.length - 1) / 2), dados.length - 1]);
  if (max === 0) return <p className="py-8 text-center text-sm text-slate-500">Sem recebimentos no período.</p>;
  return (
    <figure>
      <div className="flex items-end gap-0.5 border-b border-slate-200 pt-6" style={{ height: 176 }} aria-hidden="true">
        {dados.map((d) => (
          <div key={d.dia} className="group relative flex h-full flex-1 items-end">
            <div
              className="w-full rounded-t bg-marca-600 group-hover:bg-marca-700"
              style={{ height: d.valor > 0 ? `max(2px, ${(d.valor / max) * 100}%)` : 0 }}
            />
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-[#0f172a] px-2 py-1 text-xs text-white shadow group-hover:block">
              {rotuloX(d.dia)} · {formatar(d.valor)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-500" aria-hidden="true">
        {dados.map((d, i) => (marcas.has(i) ? <span key={d.dia}>{rotuloX(d.dia)}</span> : null))}
      </div>
      <table className="sr-only">
        <caption>{titulo}</caption>
        <tbody>{dados.filter((d) => d.valor > 0).map((d) => <tr key={d.dia}><th>{rotuloX(d.dia)}</th><td>{formatar(d.valor)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Barras horizontais com o valor escrito ao lado (leitura direta, sem eixo). */
export function Barras({ itens, vazio }: {
  itens: { rotulo: string; valor: number; texto: ReactNode; detalhe?: ReactNode }[];
  vazio: string;
}) {
  if (!itens.length) return <p className="py-6 text-center text-sm text-slate-500">{vazio}</p>;
  const max = Math.max(...itens.map((i) => i.valor), 0) || 1;
  return (
    <ul className="flex flex-col gap-3">
      {itens.map((i) => (
        <li key={i.rotulo}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{i.rotulo}{i.detalhe && <span className="text-slate-500"> · {i.detalhe}</span>}</span>
            <span className="shrink-0 font-semibold tabular-nums">{i.texto}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            <div className="h-full rounded-full bg-marca-600" style={{ width: `${Math.max(2, (i.valor / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Número de destaque com rótulo e complemento. */
/**
 * Número de destaque. `variacao` mostra a comparação com o período anterior
 * (verde quando melhora; `menorMelhor` inverte, ex.: tempo na oficina). `href` torna o cartão clicável.
 */
export function Numero({
  rotulo, valor, detalhe, variacao, menorMelhor = false, href,
}: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; variacao?: number | null; menorMelhor?: boolean; href?: string }) {
  const bom = variacao != null && variacao !== 0 && (variacao > 0) !== menorMelhor;
  const conteudo = (
    <>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</p>
      <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl lg:text-xl xl:text-2xl">{valor}</p>
      {variacao != null && (
        <p className={`mt-0.5 text-xs font-semibold ${variacao === 0 ? "text-slate-500" : bom ? "text-green-700" : "text-red-700"}`}>
          {variacao > 0 ? "▲" : variacao < 0 ? "▼" : "="} {Math.abs(variacao)}% <span className="font-normal text-slate-500">vs. período anterior</span>
        </p>
      )}
      {detalhe && <p className="mt-0.5 text-xs text-slate-500">{detalhe}</p>}
      {href && <p className="mt-1 text-xs font-semibold text-marca-700">Ver lista →</p>}
    </>
  );
  const caixa = "block rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4";
  return href ? <Link href={href} className={`${caixa} hover:border-marca-500`}>{conteudo}</Link> : <div className={caixa}>{conteudo}</div>;
}
