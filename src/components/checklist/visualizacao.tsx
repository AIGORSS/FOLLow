import {
  POSICOES_FOTO, SITUACOES, VISTAS, agruparFotos, vistaDe, agruparPorCategoria, duracaoMinutos, legendaFoto, regiaoAvaria, resumoItens, rotuloSituacao, textoDuracao,
} from "@/lib/checklist";
import { NIVEIS_COMBUSTIVEL, NOMES_AVARIA, type Avaria, type ItemChecklist, type MidiaChecklist, type Pertence } from "@/lib/tipos";
import { MapaCarro } from "./mapa-carro";

type Dados = {
  km: number | null;
  combustivel: number | null;
  itens: ItemChecklist[];
  avarias: Avaria[];
  pertences?: Pertence[] | null;
  objetos: string | null;
  observacoes: string | null;
  assinado_por: string | null;
  finalizado_em: string | null;
  assinatura_remota?: boolean;
  assinatura_agente?: string | null;
  /** Início do preenchimento e nome de quem fez (equipe da oficina). */
  iniciado_em?: string | null;
  responsavel?: string | null;
  /** Assinatura de quem fez o check-list pela oficina. */
  assinatura_oficina_dados?: string | null;
  assinatura_oficina_nome?: string | null;
  /** O que o cliente escreveu ao assinar pelo celular. */
  comentario_cliente?: string | null;
};

/** Resumo legível do aparelho a partir do user-agent. */
function aparelho(agente: string | null | undefined) {
  if (!agente) return null;
  const so = /iPhone|iPad/.test(agente) ? "iPhone/iPad" : /Android/.test(agente) ? "Android" : /Windows/.test(agente) ? "Windows" : /Mac OS/.test(agente) ? "Mac" : null;
  const nav = /Edg\//.test(agente) ? "Edge" : /CriOS|Chrome\//.test(agente) ? "Chrome" : /Firefox|FxiOS/.test(agente) ? "Firefox" : /Safari\//.test(agente) ? "Safari" : null;
  return [so, nav].filter(Boolean).join(" · ") || null;
}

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

type FotoVista = MidiaChecklist["fotos"][number];

function Miniaturas({ fotos, rotulo }: { fotos: FotoVista[] | undefined; rotulo: string }) {
  if (!fotos?.length) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      {fotos.map((f, k) => (
        <a key={k} href={f.url} target="_blank" rel="noopener noreferrer" className="block break-inside-avoid">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={f.url} alt={`${rotulo} — foto ${k + 1}`} className="h-20 w-20 rounded-lg object-cover print:h-24 print:w-24" />
        </a>
      ))}
    </span>
  );
}

/** Check-list somente leitura (tela interna, página pública e impressão). */
export function VisualizacaoChecklist({ dados, midia }: { dados: Dados; midia: MidiaChecklist }) {
  const resumo = resumoItens(dados.itens);
  const nivel = NIVEIS_COMBUSTIVEL.find((n) => n.valor === dados.combustivel);
  const pertences = dados.pertences ?? [];
  const grupos = agruparFotos(midia.fotos);
  const posicoes = POSICOES_FOTO.flatMap((p) => (grupos.posicao.get(p.id) ?? []).map((f) => ({ ...f, rotulo: p.rotulo })));
  // Fotos sem vínculo, ou cujo item/avaria/pertence não existe mais.
  const exibidas = new Set<FotoVista>([
    ...posicoes.map((f) => midia.fotos.find((x) => x.url === f.url)!),
    ...dados.itens.flatMap((_, k) => grupos.item.get(String(k)) ?? []),
    ...dados.avarias.flatMap((a) => (a.id ? grupos.avaria.get(a.id) ?? [] : [])),
    ...pertences.flatMap((p) => grupos.pertence.get(p.id) ?? []),
    ...[...grupos.video.values()].flat(),
  ]);
  const videos = [...grupos.video.values()].flat();
  const outras = midia.fotos.filter((f) => !exibidas.has(f));
  const corSituacao = (s: ItemChecklist["situacao"]) => SITUACOES.find((x) => x.valor === s)?.texto ?? "text-slate-400";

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
          {resumo.ok} OK
          {resumo.atencao > 0 && <> · <span className="text-amber-700">{resumo.atencao} em atenção</span></>}
          {" · "}<span className="text-red-700">{resumo.avaria} com problema</span> · {resumo.ausente} ausentes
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
                      {i.valor != null && i.medida && (
                        <span className="ml-1 text-xs font-semibold text-slate-700">· {i.valor.toLocaleString("pt-BR")} {i.medida.unidade}</span>
                      )}
                      {i.obs && <span className="block text-xs text-slate-500">{i.obs}</span>}
                      <Miniaturas fotos={grupos.item.get(String(i.indice))} rotulo={i.item} />
                    </span>
                    <span className={`shrink-0 text-xs font-semibold ${corSituacao(i.situacao)}`}>
                      {rotuloSituacao(i.situacao, i)}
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
            <div className="flex flex-col gap-3">
              {VISTAS.filter((v) => dados.avarias.some((a) => vistaDe(a) === v.id)).map((v) => (
                <figure key={v.id} className="break-inside-avoid">
                  <MapaCarro vista={v.id} avarias={dados.avarias} />
                  <figcaption className="mt-1 text-center text-xs text-slate-500">Vista: {v.rotulo.toLowerCase()}</figcaption>
                </figure>
              ))}
            </div>
            <ol className="flex flex-col gap-1.5 text-sm">
              {dados.avarias.map((a, i) => (
                <li key={i} className="break-inside-avoid">
                  <strong>{i + 1}.</strong> {NOMES_AVARIA[a.tipo] ?? a.tipo} · {regiaoAvaria(a.x, a.y, a.vista)}{a.descricao && ` — ${a.descricao}`}
                  {a.preexistente && <span className="ml-1 text-xs text-amber-700">(pré-existente)</span>}
                  {a.id && <Miniaturas fotos={grupos.avaria.get(a.id)} rotulo={`Avaria ${i + 1}`} />}
                </li>
              ))}
            </ol>
          </div>
        )}
      </Secao>

      {posicoes.length > 0 && (
        <Secao titulo="Fotos do veículo">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {posicoes.map((f, i) => (
              <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" className="block break-inside-avoid">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.rotulo} className="aspect-[4/3] w-full rounded-lg object-cover" />
                <span className="mt-0.5 block text-xs text-slate-600">{f.rotulo}</span>
              </a>
            ))}
          </div>
        </Secao>
      )}

      {videos.length > 0 && (
        <Secao titulo="Vídeo da volta no carro">
          {videos.map((f, i) => (
            <div key={i} className="break-inside-avoid">
              <video src={f.url} controls playsInline preload="metadata" aria-label="Vídeo da volta no carro"
                className="aspect-video w-full rounded-lg bg-black print:hidden" />
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="hidden text-sm underline print:block">
                Vídeo disponível no link do check-list
              </a>
            </div>
          ))}
        </Secao>
      )}

      {pertences.length > 0 && (
        <Secao titulo="Pertences do cliente">
          <ul className="flex flex-col gap-2 text-sm">
            {pertences.map((p) => (
              <li key={p.id} className="flex break-inside-avoid items-start justify-between gap-3">
                <span>
                  {p.descricao}
                  <Miniaturas fotos={grupos.pertence.get(p.id)} rotulo={p.descricao} />
                </span>
                {p.devolvido != null && (
                  <span className={`shrink-0 text-xs font-semibold ${p.devolvido ? "text-green-700" : "text-red-700"}`}>
                    {p.devolvido ? "Devolvido" : "Não conferido"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Secao>
      )}

      {outras.length > 0 && (
        <Secao titulo={posicoes.length ? `Outras fotos (${outras.length})` : `Fotos (${outras.length})`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {outras.map((f, i) => (
              <a key={i} href={f.url} target="_blank" rel="noopener noreferrer" className="block break-inside-avoid">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.legenda ?? legendaFoto(f.referencia, dados) ?? `Foto ${i + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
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
        <Secao titulo={dados.assinatura_oficina_dados ? "Assinaturas" : "Assinatura do cliente"}>
          {dados.comentario_cliente && (
            <blockquote className="mb-3 rounded-lg border-l-4 border-marca-500 bg-marca-50 px-3 py-2 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-marca-700">Comentário do cliente ao assinar</p>
              <p className="whitespace-pre-line text-slate-800">“{dados.comentario_cliente}”</p>
            </blockquote>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              {midia.assinatura && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={midia.assinatura} alt={`Assinatura de ${dados.assinado_por}`} className="h-28 w-auto rounded bg-[#fff] p-1" />
              )}
              <p className="mt-1 border-t border-slate-300 pt-1 text-sm">
                {dados.assinado_por} · {dataHora(dados.finalizado_em)}
              </p>
              <p className="text-xs text-slate-500">Cliente</p>
            </div>
            {dados.assinatura_oficina_dados && (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={dados.assinatura_oficina_dados} alt={`Assinatura de ${dados.assinatura_oficina_nome ?? "responsável da oficina"}`} className="h-28 w-auto rounded bg-[#fff] p-1" />
                <p className="mt-1 border-t border-slate-300 pt-1 text-sm">{dados.assinatura_oficina_nome}</p>
                <p className="text-xs text-slate-500">Responsável pela oficina</p>
              </div>
            )}
          </div>
          {dados.assinatura_remota && (
            <p className="mt-1 text-xs text-slate-600">
              Assinado pelo cliente no próprio celular, pelo link enviado{aparelho(dados.assinatura_agente) ? ` (${aparelho(dados.assinatura_agente)})` : ""}.
            </p>
          )}
          {(dados.responsavel || dados.iniciado_em) && (
            <p className="mt-1 text-xs text-slate-600">
              {[
                dados.responsavel && `Check-list feito por ${dados.responsavel}`,
                textoDuracao(duracaoMinutos(dados.iniciado_em, dados.finalizado_em)) && `preenchido em ${textoDuracao(duracaoMinutos(dados.iniciado_em, dados.finalizado_em))}`,
              ].filter(Boolean).join(" · ")}.
            </p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            O cliente declara estar de acordo com o estado do veículo descrito neste check-list no momento da entrada.
          </p>
        </Secao>
      )}
    </div>
  );
}
