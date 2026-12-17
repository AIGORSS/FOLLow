import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { ESTADOS, dataBR, faixaSaude, ultimoAcessoTexto, type EstadoLicenca } from "@/lib/licenca";
import { Alerta, Cartao, Etiqueta, CabecalhoPainel } from "@/components/ui";
import type { OficinaLista } from "../tipos";

export const metadata: Metadata = { title: "Plataforma · uso" };

type Funil = {
  dias: number;
  etapas: { chave: string; rotulo: string; total: number }[];
  oficinas: { id: string; nome: string; em_teste: boolean; licenca_ate: string | null; estado: EstadoLicenca; liberada_em: string; etapa: string }[];
};

const PERIODOS = [30, 90, 180, 365];

export default async function PaginaUso({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const p = await searchParams;
  const dias = PERIODOS.includes(Number(p.dias)) ? Number(p.dias) : 90;
  const { supabase } = await obterSessao();
  const [{ data: f, error }, { data: l }] = await Promise.all([
    supabase.rpc("plataforma_funil", { p_dias: dias }),
    supabase.rpc("plataforma_oficinas"),
  ]);
  const funil = f as Funil | null;
  const oficinas = ((l ?? []) as OficinaLista[]).filter((o) => o.acesso === "liberada" && o.saude)
    .sort((a, b) => (a.saude?.nota ?? 0) - (b.saude?.nota ?? 0));
  const topo = Math.max(1, funil?.etapas[0]?.total ?? 1);
  const rotuloEtapa = Object.fromEntries((funil?.etapas ?? []).map((e) => [e.chave, e.rotulo]));
  const emTeste = (funil?.oficinas ?? []).filter((o) => o.em_teste);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Uso das oficinas</h1>
        <p className="mt-1 text-sm text-slate-600">Quem está usando de verdade, quem está esfriando e como anda o teste grátis.</p>
      </div>
      {error && <Alerta>{error.message}</Alerta>}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <CabecalhoPainel titulo="Funil do teste grátis" icone="grafico" tom="marca" className="mb-0" />
          <nav className="flex gap-1.5" aria-label="Período">
            {PERIODOS.map((d) => (
              <Link key={d} href={`/plataforma/uso?dias=${d}`} aria-current={d === dias ? "page" : undefined}
                className={`flex min-h-10 items-center rounded-full border px-3 text-sm font-semibold ${d === dias ? "border-marca-600 bg-marca-50 text-marca-700" : "border-slate-300 bg-white text-slate-700"}`}>
                {d} dias
              </Link>
            ))}
          </nav>
        </div>
        <Cartao>
          <p className="text-sm text-slate-600">Oficinas liberadas nos últimos {dias} dias e até onde chegaram.</p>
          <ul className="mt-4 flex flex-col gap-3">
            {(funil?.etapas ?? []).map((e, i, todas) => {
              const ant = i > 0 ? todas[i - 1].total : e.total;
              const conv = ant ? Math.round((e.total / ant) * 100) : 0;
              return (
                <li key={e.chave}>
                  <div className="flex justify-between text-sm">
                    <span>{e.rotulo}</span>
                    <span className="font-semibold">{e.total}{i > 0 && <span className="ml-2 font-normal text-slate-500">{conv}% da etapa anterior</span>}</span>
                  </div>
                  <div className="mt-1 h-3 rounded-full bg-slate-100">
                    <div className="h-3 rounded-full bg-marca-500" style={{ width: `${(e.total / topo) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Cartao>
        {emTeste.length > 0 && (
          <Cartao>
            <h3 className="font-bold">Em teste agora</h3>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {emTeste.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/plataforma/oficinas/${o.id}`} className="font-semibold hover:underline">{o.nome}</Link>
                  <span className="text-slate-600">parou em: <strong>{rotuloEtapa[o.etapa] ?? o.etapa}</strong>{o.licenca_ate ? ` · teste até ${dataBR(o.licenca_ate)}` : ""}</span>
                </li>
              ))}
            </ul>
          </Cartao>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <CabecalhoPainel titulo="Saúde das oficinas" icone="alvo" tom="verde" className="mb-0" />
        <p className="-mt-2 text-sm text-slate-600">Nota de 0 a 100: frequência de acesso, atendimentos na semana e equipe usando. As piores primeiro.</p>
        <ul className="grid gap-2 md:grid-cols-2">
          {oficinas.map((o) => {
            const s = o.saude!;
            const fx = faixaSaude(s.nota);
            return (
              <li key={o.oficina_id}>
                <Link href={`/plataforma/oficinas/${o.oficina_id}`} className="block painel p-4 hover:border-marca-300">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{o.nome}</p>
                      <p className="text-xs text-slate-500">{o.plano ?? "Sem plano"} · <Etiqueta cor={ESTADOS[o.licenca_estado].cor}>{ESTADOS[o.licenca_estado].rotulo}</Etiqueta></p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold">{s.nota}</p>
                      <Etiqueta cor={fx.cor}>{fx.rotulo}</Etiqueta>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {ultimoAcessoTexto(s.dias_sem_acesso)} · {s.atendimentos_7d} atend. na semana · {s.usuarios_ativos_7d}/{s.equipe} da equipe ativa · {s.dias_ativos_14d} de 14 dias
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
