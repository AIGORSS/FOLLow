import Link from "next/link";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { limparBusca } from "@/lib/validacao";
import { moeda } from "@/lib/orcamento";
import { abaixoDoMinimo, itensPedido, quantidade, type PecaEstoque } from "@/lib/estoque";
import { carregarPecasParaOs } from "@/lib/estoque-dados";
import { BotaoLink, Cabecalho, CabecalhoPainel, Indicador, Vazio } from "@/components/ui";
import { Icone } from "@/components/icone";
import { AtualizarTempoReal } from "@/components/os/tempo-real";

export const metadata: Metadata = { title: "Estoque" };

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export default async function Estoque({ searchParams }: { searchParams: Promise<{ q?: string; f?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const editor = podeEditarCadastros(perfil.papel);
  const params = await searchParams;
  const q = limparBusca(params.q);
  const soBaixo = params.f === "baixo";

  let consulta = supabase
    .from("pecas")
    .select("id, descricao, codigo, marca, custo, estoque_atual, estoque_minimo")
    .eq("ativo", true)
    .order("descricao")
    .limit(1000);
  if (q) consulta = consulta.or(`descricao.ilike.%${q}%,codigo.ilike.%${q}%,marca.ilike.%${q}%`);
  const [{ data }, pedidas] = await Promise.all([consulta, editor ? carregarPecasParaOs(supabase) : Promise.resolve([])]);
  const pecas = (data ?? []) as PecaEstoque[];
  // Peças que faltam para as OS em aberto (busca não filtra: o pedido considera o catálogo todo).
  const faltamOs = q ? 0 : itensPedido(pecas, pedidas).filter((i) => i.paraOs > 0 && i.paraOs > Math.max(0, i.saldo)).length;
  const baixas = pecas.filter(abaixoDoMinimo);
  const lista = soBaixo ? baixas : pecas;
  const valor = pecas.reduce((s, p) => s + Math.max(0, Number(p.estoque_atual)) * Number(p.custo), 0);
  const link = (f: boolean) => `/estoque?${new URLSearchParams({ ...(q ? { q } : {}), ...(f ? { f: "baixo" } : {}) })}`;

  return (
    <>
      <Cabecalho
        titulo="Estoque"
        descricao="Saldo das peças da prateleira. A peça usada na OS dá baixa sozinha quando o carro é entregue."
        acoes={editor && (baixas.length > 0 || faltamOs > 0) ? <BotaoLink href="/estoque/pedido">Pedido ao fornecedor</BotaoLink> : undefined}
      />
      <AtualizarTempoReal oficinaId={perfil.oficina_id} tabelas={["estoque_movimentos"]} />
      {faltamOs > 0 && (
        <div className="painel mb-4 flex flex-wrap items-center gap-3 border-amber-200 bg-amber-50/70 p-3 sm:p-4">
          <span aria-hidden className="chip-painel chip-ambar"><Icone nome="alerta" className="h-[18px] w-[18px]" /></span>
          <p className="min-w-0 flex-1 text-sm text-amber-950">
            <span className="font-semibold">{faltamOs === 1 ? "1 peça aprovada em OS" : `${faltamOs} peças aprovadas em OS`}</span>{" "}
            {faltamOs === 1 ? "não tem" : "não têm"} saldo suficiente no estoque.
          </p>
          <Link href="/estoque/pedido" className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-amber-900 shadow-sm hover:bg-amber-100">
            Ver no pedido <Icone nome="seta" className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Indicador rotulo="Peças ativas" valor={pecas.length} icone="peca" tom="marca" />
        <Indicador rotulo="Abaixo do mínimo" valor={baixas.length} icone="alerta" tom={baixas.length ? "vermelho" : "verde"}
          destaque={baixas.length > 0} href={link(!soBaixo)} ativo={soBaixo}
          dica={soBaixo ? "Toque para ver todas" : "Toque para filtrar"} />
        <Indicador rotulo="Valor em estoque" valor={moeda(valor)} icone="dinheiro" tom="verde" dica="pelo custo" className="col-span-2 sm:col-span-1" />
      </div>

      <form role="search" className="mb-4">
        <label htmlFor="q" className="sr-only">Buscar peça</label>
        {soBaixo && <input type="hidden" name="f" value="baixo" />}
        <span className="relative block">
          <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Buscar por descrição, código ou marca"
            className="campo-moderno min-h-11 w-full pl-9 pr-3 text-base sm:text-sm" />
        </span>
      </form>

      {lista.length === 0 ? (
        <Vazio icone="peca" titulo={soBaixo ? "Nenhuma peça abaixo do mínimo" : q ? "Nenhuma peça encontrada" : "Nenhuma peça cadastrada"}>
          {!soBaixo && !q && editor && (
            <p className="mt-2 text-sm">Cadastre as peças em <Link href="/ajustes/pecas" className="font-medium text-marca-700 underline">Ajustes → Peças</Link>, com o estoque mínimo de cada uma.</p>
          )}
        </Vazio>
      ) : (
        <section className="painel overflow-hidden">
          <CabecalhoPainel className="mb-0 border-b border-slate-100 px-4 py-3 sm:px-5" titulo={soBaixo ? "Abaixo do mínimo" : "Peças na prateleira"}
            icone={soBaixo ? "alerta" : "caixa"} tom={soBaixo ? "vermelho" : "grafite"} contagem={lista.length}
            descricao="Saldo atual · barra mostra o saldo frente ao mínimo" />
          <ul className="divide-y divide-slate-100">
            {lista.map((p) => {
              const baixo = abaixoDoMinimo(p);
              const minimo = Number(p.estoque_minimo);
              const atual = Math.max(0, Number(p.estoque_atual));
              const pct = minimo > 0 ? Math.min(100, Math.round((atual / (minimo * 2)) * 100)) : null;
              return (
                <li key={p.id}>
                  <Link href={`/estoque/${p.id}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-marca-50/50 sm:px-5">
                    <span aria-hidden className={cx("inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", baixo ? "bg-red-50 text-red-600" : "bg-slate-100 text-slate-500")}>
                      <Icone nome="peca" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.descricao}</p>
                      <p className="truncate text-sm text-slate-500">
                        {[p.codigo, p.marca].filter(Boolean).join(" · ") || "—"}
                        {minimo > 0 && ` · mínimo ${quantidade(p.estoque_minimo)}`}
                      </p>
                      {pct !== null && (
                        <div className="mt-1.5 h-1.5 max-w-56 overflow-hidden rounded-full bg-slate-100">
                          <div className="barra-progresso h-full rounded-full" style={{ width: `${Math.max(pct, 4)}%`,
                            ...(baixo ? { "--barra-de": "#f87171", "--barra-ate": "#dc2626" } : { "--barra-de": "#4ade80", "--barra-ate": "#16a34a" }) } as CSSProperties} />
                        </div>
                      )}
                    </div>
                    <span className={cx("selo-numero text-lg", baixo ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-800")}>
                      {quantidade(p.estoque_atual)}
                      {baixo && <span className="sr-only"> (abaixo do mínimo, repor)</span>}
                    </span>
                    <Icone nome="seta" className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-marca-600" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
