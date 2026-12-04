"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NOMES_STATUS } from "@/lib/tipos";
import {
  filtrarCarros, mesmoFiltro, porEtapa, ROTULO_MOTIVO, tituloFiltro,
  type Atencao, type CarroPainel, type Filtro,
} from "@/lib/painel";
import { Alerta, Cartao, Etiqueta, Placa } from "@/components/ui";
import { acaoTarefa } from "./atendimentos/os-actions";
import { avisar } from "@/components/toast";

type Numero = { rotulo: string; valor: string | number; filtro?: Filtro; href?: string; alerta?: boolean };

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Números do pátio que abrem a lista de carros logo abaixo, e quantidade por etapa. */
export function PainelPatio({ carros, numeros }: { carros: CarroPainel[]; numeros: Numero[] }) {
  const [filtro, setFiltro] = useState<Filtro | null>(null);
  const alternar = (f: Filtro) => setFiltro((atual) => (mesmoFiltro(atual, f) ? null : f));
  const lista = filtro ? filtrarCarros(carros, filtro) : [];
  const etapas = porEtapa(carros);
  const maxEtapa = Math.max(1, ...etapas.map((e) => e.quantidade));

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {numeros.map((n) => {
          const classe = cx(
            "rounded-xl border bg-white p-4 text-left shadow-sm transition-colors hover:border-marca-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600",
            n.filtro && mesmoFiltro(filtro, n.filtro) ? "border-marca-600 ring-2 ring-marca-600" : n.alerta ? "border-red-300" : "border-slate-200",
          );
          const conteudo = (
            <>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{n.rotulo}</p>
              <p className={cx("mt-1 text-3xl font-bold tabular-nums", n.alerta && "text-red-700")}>{n.valor}</p>
              <p className="mt-0.5 text-xs text-slate-500">{n.filtro ? (mesmoFiltro(filtro, n.filtro) ? "Toque para fechar" : "Toque para ver a lista") : "Abrir →"}</p>
            </>
          );
          return n.filtro ? (
            <button key={n.rotulo} type="button" aria-pressed={mesmoFiltro(filtro, n.filtro)} aria-controls="lista-painel" className={classe} onClick={() => alternar(n.filtro!)}>
              {conteudo}
            </button>
          ) : (
            <Link key={n.rotulo} href={n.href ?? "/"} className={classe}>{conteudo}</Link>
          );
        })}
      </div>

      <div id="lista-painel" aria-live="polite">
        {filtro && (
          <Cartao className="mb-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">{tituloFiltro(filtro)} <span className="text-slate-500">({lista.length})</span></h2>
              <button type="button" className="rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100" onClick={() => setFiltro(null)}>Fechar ✕</button>
            </div>
            {lista.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">Nenhum veículo aqui agora.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {lista.map((c) => (
                  <li key={c.id}>
                    <Link href={`/atendimentos/${c.id}`} className="-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-3 hover:bg-slate-50">
                      <Placa valor={c.placa} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{c.veiculo || "Veículo"} · {c.cliente}</span>
                        <span className="block text-xs text-slate-500">
                          nº {c.numero} · {NOMES_STATUS[c.status]}{c.previsao && ` · previsão ${c.previsao}`}
                        </span>
                      </span>
                      {c.atrasado && <Etiqueta cor="vermelho">Atrasado</Etiqueta>}
                      <span aria-hidden className="text-slate-400">›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        )}
      </div>

      <Cartao className="mb-6">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-semibold">Pátio por etapa</h2>
          <span className="text-xs text-slate-500">Toque numa etapa para ver os carros</span>
        </div>
        <ul className="flex flex-col gap-1">
          {etapas.map((e) => {
            const f: Filtro = { tipo: "status", status: e.status };
            const ativo = mesmoFiltro(filtro, f);
            return (
              <li key={e.status}>
                <button
                  type="button"
                  aria-pressed={ativo}
                  aria-controls="lista-painel"
                  onClick={() => alternar(f)}
                  className={cx("group grid w-full grid-cols-[9rem_1fr_2rem] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50 sm:grid-cols-[11rem_1fr_2rem]", ativo && "bg-marca-50")}
                >
                  <span className={cx("truncate", ativo && "font-semibold")}>{e.rotulo}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                    <span
                      className="block h-full rounded-full bg-marca-600 transition-[width] group-hover:bg-marca-700"
                      style={{ width: e.quantidade ? `max(6px, ${(e.quantidade / maxEtapa) * 100}%)` : 0 }}
                    />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{e.quantidade}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Cartao>
    </>
  );
}

const COR_MOTIVO: Record<Atencao["motivo"], "vermelho" | "laranja" | "verde" | "cinza"> = {
  atrasado: "vermelho", orcamento: "laranja", pronto: "verde", pecas: "cinza", sem_responsavel: "cinza",
};

/** Fila do que precisa de ação, com atalhos de 1 toque. */
export function PrecisaAtencao({ itens }: { itens: Atencao[] }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const visiveis = todos ? itens : itens.slice(0, 6);

  function receber(tarefaId: string) {
    setErro(null);
    setOcupado(tarefaId);
    iniciar(async () => {
      const r = await acaoTarefa(tarefaId, "concluir");
      if (r.erro) setErro(r.erro);
      else avisar("Peça marcada como recebida.");
      setOcupado(null);
      router.refresh();
    });
  }

  return (
    <Cartao className="mb-6">
      <h2 className="mb-3 font-semibold">Precisa de atenção{itens.length > 0 && <span className="text-slate-500"> ({itens.length})</span>}</h2>
      {erro && <div className="mb-3"><Alerta>{erro}</Alerta></div>}
      {itens.length === 0 ? (
        <p className="text-sm text-slate-500">Tudo em dia: nenhum carro atrasado, orçamento parado ou peça esperando.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visiveis.map((i) => (
            <li key={i.chave} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Etiqueta cor={COR_MOTIVO[i.motivo]}>{ROTULO_MOTIVO[i.motivo]}</Etiqueta>
                <Link href={`/atendimentos/${i.atendimentoId}`} className="text-sm font-semibold hover:underline">
                  {i.placa} · nº {i.numero}
                </Link>
                <span className="text-sm text-slate-600">{i.veiculo} · {i.cliente}</span>
              </div>
              <p className="mt-1 text-sm text-slate-700">{i.texto}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {i.pecas?.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={pendente}
                    onClick={() => receber(p.id)}
                    className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-60"
                  >
                    {ocupado === p.id ? "Salvando…" : `✓ Recebi: ${p.descricao}`}
                  </button>
                ))}
                {i.whatsapp && (
                  <a href={i.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center rounded-lg bg-green-700 px-3 text-sm font-semibold text-white hover:bg-green-800">
                    Chamar no WhatsApp
                  </a>
                )}
                <Link href={`/atendimentos/${i.atendimentoId}`} className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-medium text-marca-700 hover:bg-marca-50">
                  Abrir atendimento →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {itens.length > 6 && (
        <button type="button" className="mt-3 text-sm font-medium text-marca-700 hover:underline" onClick={() => setTodos((v) => !v)}>
          {todos ? "Mostrar menos" : `Ver todos (${itens.length})`}
        </button>
      )}
    </Cartao>
  );
}
