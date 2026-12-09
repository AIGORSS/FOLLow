import { PRIORIDADES, moeda, numeroParaTexto, totalItem, type Prioridade, type TipoItem } from "@/lib/orcamento";

export type ItemVisivel = {
  id?: string;
  tipo: TipoItem;
  descricao: string;
  quantidade: number;
  preco_unitario: number;
  desconto: number;
  prioridade: Prioridade;
  prazo_dias: number | null;
  aprovado: boolean | null;
  /** Texto do catálogo de serviços, em linguagem simples, para o cliente. */
  explicacao?: string | null;
  /** Por que o serviço é necessário (diagnóstico). */
  justificativa?: string | null;
  /** Foto do diagnóstico (URL já assinada). */
  fotoUrl?: string | null;
  lembrar_depois?: boolean;
};

const COR_PRIORIDADE: Record<Prioridade, string> = {
  urgente: "border-red-200 bg-red-50 text-red-800",
  recomendado: "border-amber-200 bg-amber-50 text-amber-800",
  pode_esperar: "border-slate-200 bg-slate-50 text-slate-700",
};

const qtd = (n: number) => (Number.isInteger(n) ? String(n) : numeroParaTexto(n));

/**
 * Itens do orçamento agrupados por prioridade + totais. Sem hooks: serve para
 * páginas do servidor e, com `selecionados`/`onAlternar`, para a aprovação do cliente.
 */
export function VisualizacaoOrcamento({
  itens, desconto, totais, observacoes, selecionados, onAlternar, mostrarResposta,
}: {
  itens: ItemVisivel[];
  desconto: number;
  totais: { servicos: number; pecas: number; total: number; aprovado?: number | null };
  observacoes?: string | null;
  selecionados?: boolean[];
  onAlternar?: (indice: number) => void;
  mostrarResposta?: boolean;
}) {
  const indexados = itens.map((item, indice) => ({ item, indice }));
  return (
    <div className="flex flex-col gap-4">
      {PRIORIDADES.map((p) => {
        const grupo = indexados.filter(({ item }) => item.prioridade === p.valor);
        if (!grupo.length) return null;
        return (
          <section key={p.valor} className="break-inside-avoid rounded-xl border border-slate-200 bg-white shadow-sm">
            <header className={`flex items-center justify-between gap-2 rounded-t-xl border-b px-4 py-2 ${COR_PRIORIDADE[p.valor]}`}>
              <h3 className="font-semibold">{p.rotulo}</h3>
              <span className="text-xs">{p.descricao}</span>
            </header>
            <ul className="divide-y divide-slate-100">
              {grupo.map(({ item, indice }) => {
                const marcado = selecionados?.[indice];
                const conteudo = (
                  <>
                    {selecionados && (
                      <input type="checkbox" checked={Boolean(marcado)} onChange={() => onAlternar?.(indice)}
                        aria-label={`Aprovar ${item.descricao}`} className="mt-0.5 h-5 w-5 shrink-0 accent-green-600 print:hidden" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={`font-medium ${selecionados && !marcado ? "text-slate-400 line-through" : ""}`}>{item.descricao}</p>
                      <p className="text-xs text-slate-500">
                        {item.tipo === "servico" ? "Serviço" : "Peça"}
                        {item.quantidade !== 1 && ` · ${qtd(item.quantidade)} × ${moeda(item.preco_unitario)}`}
                        {item.desconto > 0 && ` · desconto ${moeda(item.desconto)}`}
                        {item.prazo_dias != null && item.tipo === "peca" && ` · prazo ${item.prazo_dias} dia(s)`}
                      </p>
                      {item.justificativa && (
                        <p className="mt-1 text-sm text-slate-700"><span className="font-semibold">Por quê:</span> {item.justificativa}</p>
                      )}
                      {item.fotoUrl && (
                        <a href={item.fotoUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={item.fotoUrl} alt={`Foto: ${item.descricao}`} loading="lazy"
                            className="h-24 w-32 rounded-lg border border-slate-200 object-cover" />
                        </a>
                      )}
                      {item.explicacao && (
                        <details className="mt-1 text-sm">
                          <summary className="cursor-pointer text-xs font-semibold text-marca-700">O que é isso?</summary>
                          <p className="mt-1 whitespace-pre-line text-slate-700">{item.explicacao}</p>
                        </details>
                      )}
                      {mostrarResposta && item.aprovado != null && (
                        <p className={`text-xs font-semibold ${item.aprovado ? "text-green-700" : "text-red-700"}`}>
                          {item.aprovado ? "Aprovado" : item.lembrar_depois ? "Não aprovado · lembrar depois" : "Não aprovado"}
                        </p>
                      )}
                    </div>
                    <span className={`shrink-0 font-semibold tabular-nums ${selecionados && !marcado ? "text-slate-400" : ""}`}>
                      {moeda(totalItem(item))}
                    </span>
                  </>
                );
                return (
                  <li key={item.id ?? indice}>
                    {selecionados ? (
                      <label className="flex cursor-pointer items-start gap-3 px-4 py-3">{conteudo}</label>
                    ) : (
                      <div className="flex items-start gap-3 px-4 py-3">{conteudo}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <section className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <dl className="flex flex-col gap-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-slate-600">Serviços</dt><dd className="tabular-nums">{moeda(totais.servicos)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-600">Peças</dt><dd className="tabular-nums">{moeda(totais.pecas)}</dd></div>
          {desconto > 0 && (
            <div className="flex justify-between"><dt className="text-slate-600">Desconto</dt><dd className="tabular-nums">− {moeda(desconto)}</dd></div>
          )}
          <div className="mt-1 flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
            <dt>Total</dt><dd className="tabular-nums">{moeda(totais.total)}</dd>
          </div>
          {totais.aprovado != null && totais.aprovado !== totais.total && (
            <div className="flex justify-between font-semibold text-green-700">
              <dt>Total aprovado</dt><dd className="tabular-nums">{moeda(totais.aprovado)}</dd>
            </div>
          )}
        </dl>
        {observacoes && <p className="mt-3 whitespace-pre-line border-t border-slate-100 pt-3 text-sm text-slate-700">{observacoes}</p>}
      </section>
    </div>
  );
}

