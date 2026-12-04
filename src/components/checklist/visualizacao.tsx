import { agruparPorCategoria, resumoItens } from "@/lib/checklist";
import { NIVEIS_COMBUSTIVEL, NOMES_AVARIA, type Avaria, type ItemChecklist, type MidiaChecklist } from "@/lib/tipos";
import { MapaCarro } from "./mapa-carro";

type Dados = {
  km: number | null;
  combustivel: number | null;
  itens: ItemChecklist[];
  avarias: Avaria[];
  objetos: string | null;
  observacoes: string | null;
  assinado_por: string | null;
  finalizado_em: string | null;
};

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-4 sm:p-5 print:rounded-none print:border-0 print:border-t print:p-0 print:pt-3">
      <h2 className="mb-3 font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

/** Check-list somente leitura (tela interna, página pública e impressão). */
export function VisualizacaoChecklist({ dados, midia }: { dados: Dados; midia: MidiaChecklist }) {
  const resumo = resumoItens(dados.itens);
  const nivel = NIVEIS_COMBUSTIVEL.find((n) => n.valor === dados.combustivel);

  return (
    <div className="flex flex-col gap-4">
      <Secao titulo="Entrada">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-slate-500">Quilometragem</dt>
            <dd className="font-semibold">{dados.km != null ? `${dados.km.toLocaleString("pt-BR")} km` : "—"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Combustível</dt>
            <dd className="font-semibold">{nivel?.rotulo ?? "—"}</dd>
            {dados.combustivel != null && (
              <div className="mt-1 h-2 w-full overflow-hidden rounded bg-slate-200">
                <div className="h-full bg-marca-500" style={{ width: `${Math.max(dados.combustivel, 4)}%` }} />
              </div>
            )}
          </div>
        </dl>
      </Secao>

      <Secao titulo="Itens verificados">
        <p className="mb-3 text-sm text-slate-600">
          {resumo.ok} OK · <span className="text-marca-700">{resumo.avaria} com avaria</span> · {resumo.ausente} ausentes
          {resumo.pendente > 0 && ` · ${resumo.pendente} não verificados`}
        </p>
        <div className="flex flex-col gap-3">
          {agruparPorCategoria(dados.itens).map(([categoria, itens]) => (
            <div key={categoria} className="break-inside-avoid">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{categoria}</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {itens.map((i) => (
                  <li key={i.indice} className="flex items-start justify-between gap-3 py-1.5">
                    <span>
                      {i.item}
                      {i.obs && <span className="block text-xs text-slate-500">{i.obs}</span>}
                    </span>
                    <span className={`shrink-0 text-xs font-semibold ${
                      i.situacao === "ok" ? "text-green-700" : i.situacao === "avaria" ? "text-marca-700" : i.situacao === "ausente" ? "text-slate-600" : "text-slate-400"
                    }`}>
                      {i.situacao === "ok" ? "OK" : i.situacao === "avaria" ? "Avaria" : i.situacao === "ausente" ? "Ausente" : "—"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Secao>

      <Secao titulo="Avarias na lataria">
        {dados.avarias.length === 0 ? (
          <p className="text-sm text-slate-600">Nenhuma avaria marcada.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <MapaCarro avarias={dados.avarias} />
            <ol className="flex flex-col gap-1.5 text-sm">
              {dados.avarias.map((a, i) => (
                <li key={i}><strong>{i + 1}.</strong> {NOMES_AVARIA[a.tipo]}{a.descricao && ` — ${a.descricao}`}</li>
              ))}
            </ol>
          </div>
        )}
      </Secao>

      {midia.fotos.length > 0 && (
        <Secao titulo={`Fotos (${midia.fotos.length})`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {midia.fotos.map((f, i) => (
              <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" className="block break-inside-avoid">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.legenda ?? `Foto ${i + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
              </a>
            ))}
          </div>
        </Secao>
      )}

      {(dados.objetos || dados.observacoes) && (
        <Secao titulo="Observações">
          {dados.objetos && (
            <p className="mb-2 text-sm"><span className="font-medium">Objetos deixados no veículo:</span> {dados.objetos}</p>
          )}
          {dados.observacoes && <p className="whitespace-pre-line text-sm">{dados.observacoes}</p>}
        </Secao>
      )}

      {dados.finalizado_em && (
        <Secao titulo="Assinatura do cliente">
          {midia.assinatura && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={midia.assinatura} alt={`Assinatura de ${dados.assinado_por}`} className="h-28 w-auto rounded bg-[#fff] p-1" />
          )}
          <p className="mt-1 border-t border-slate-300 pt-1 text-sm">
            {dados.assinado_por} · {dataHora(dados.finalizado_em)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            O cliente declara estar de acordo com o estado do veículo descrito neste check-list no momento da entrada.
          </p>
        </Secao>
      )}
    </div>
  );
}
