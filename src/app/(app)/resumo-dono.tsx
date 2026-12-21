import Link from "next/link";
import type { CSSProperties } from "react";
import { moeda } from "@/lib/orcamento";
import { linkWhatsAppMensagem } from "@/lib/notificacoes";
import { diaCurtoExtenso, pctMeta, textoResumoDono, variacao, type ResumoDono } from "@/lib/resumo-dono";
import { Icone } from "@/components/icone";

const TOM_VARIACAO = { sobe: "bg-green-50 text-green-800", desce: "bg-red-50 text-red-700", igual: "bg-slate-100 text-slate-600" };

/** Cartão do dono no celular: o dia em 5 segundos, de fora da oficina, e um toque para mandar ao sócio. */
export function ResumoDoDono({ r }: { r: ResumoDono }) {
  const v = variacao(r.recebidoHoje, r.recebidoOntem);
  const pct = pctMeta(r.recebidoMes, r.meta);
  const movimento = [
    { rotulo: r.entraram === 1 ? "Entrou" : "Entraram", valor: r.entraram, href: "/atendimentos" },
    { rotulo: r.aprovados.quantidade === 1 ? "Aprovado" : "Aprovados", valor: r.aprovados.quantidade, extra: r.aprovados.valor > 0 ? moeda(r.aprovados.valor) : null, href: "/atendimentos" },
    { rotulo: r.entregues === 1 ? "Entregue" : "Entregues", valor: r.entregues, href: "/atendimentos?todos=1" },
  ];
  return (
    <section aria-labelledby="titulo-resumo-dono" className="painel mb-4 overflow-hidden md:hidden">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h2 id="titulo-resumo-dono" className="text-sm font-bold">Resumo de hoje</h2>
          <p className="text-xs capitalize text-slate-500">{diaCurtoExtenso(r.dia)}</p>
        </div>
        <a
          href={linkWhatsAppMensagem("https://wa.me/", textoResumoDono(r))}
          target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-green-200 bg-green-50 px-3 text-sm font-semibold text-green-800 hover:bg-green-100"
        >
          <Icone nome="conversa" className="h-4 w-4" /> Enviar
        </a>
      </div>

      <Link href="/financeiro" className="block px-4 pb-3 pt-3">
        <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">Recebido hoje</span>
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="text-3xl font-bold tracking-tight tabular-nums">{moeda(r.recebidoHoje)}</span>
          {v && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${TOM_VARIACAO[v.tom]}`}>{v.texto}</span>}
        </span>
        <span className="mt-2 block text-sm text-slate-600">
          No mês <strong className="tabular-nums text-slate-900">{moeda(r.recebidoMes)}</strong>
          {r.meta ? <> de {moeda(r.meta)} · <strong className="tabular-nums text-slate-900">{pct}%</strong></> : null}
        </span>
        {r.meta && pct != null && (
          <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.min(pct, 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Meta do mês">
            <span className="barra-progresso block h-full rounded-full"
              style={{ width: `${Math.max(Math.min(pct, 100), 2)}%`, "--barra-de": "#60a5fa", "--barra-ate": "#2563eb" } as CSSProperties} />
          </span>
        )}
      </Link>

      <dl className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 text-center">
        {movimento.map((m) => (
          <Link key={m.rotulo} href={m.href} className="px-1 py-3 hover:bg-slate-50">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{m.rotulo}</dt>
            <dd className="text-xl font-bold tabular-nums">{m.valor}</dd>
            {m.extra && <dd className="text-[11px] tabular-nums text-slate-500">{m.extra}</dd>}
          </Link>
        ))}
      </dl>

      <a href="#agora" className={`flex min-h-12 items-center gap-2 border-t px-4 text-sm font-semibold ${
        r.pendencias > 0 ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-100 text-green-800"}`}>
        <Icone nome={r.pendencias > 0 ? "raio" : "check"} className="h-4 w-4 shrink-0" />
        <span className="flex-1">
          {r.pendencias > 0
            ? `${r.pendencias} ${r.pendencias === 1 ? "item pede" : "itens pedem"} sua ação`
            : "Nada pendente agora"}
          {r.patio.atrasados > 0 && ` · ${r.patio.atrasados} ${r.patio.atrasados === 1 ? "carro atrasado" : "carros atrasados"}`}
        </span>
        {r.pendencias > 0 && <Icone nome="seta" className="h-4 w-4 shrink-0 rotate-90" />}
      </a>
    </section>
  );
}
