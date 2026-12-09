import Link from "next/link";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { limparBusca } from "@/lib/validacao";
import { moeda } from "@/lib/orcamento";
import { abaixoDoMinimo, itensPedido, quantidade, type PecaEstoque } from "@/lib/estoque";
import { carregarPecasParaOs } from "@/lib/estoque-dados";
import { BotaoLink, Cabecalho, Vazio } from "@/components/ui";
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
        <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {faltamOs === 1 ? "1 peça aprovada em OS não tem" : `${faltamOs} peças aprovadas em OS não têm`} saldo suficiente no estoque.{" "}
          <Link href="/estoque/pedido" className="font-semibold underline">Ver no pedido ao fornecedor</Link>
        </p>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Peças ativas</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{pecas.length}</p>
        </div>
        <Link href={link(!soBaixo)} aria-pressed={soBaixo}
          className={cx("rounded-xl border bg-white p-4 shadow-sm hover:border-marca-500", soBaixo ? "border-marca-600 ring-2 ring-marca-600" : baixas.length ? "border-red-300" : "border-slate-200")}>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Abaixo do mínimo</p>
          <p className={cx("mt-1 text-2xl font-bold tabular-nums", baixas.length > 0 && "text-red-700")}>{baixas.length}</p>
          <p className="text-xs text-slate-500">{soBaixo ? "Toque para ver todas" : "Toque para filtrar"}</p>
        </Link>
        <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Valor em estoque (custo)</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{moeda(valor)}</p>
        </div>
      </div>

      <form role="search" className="mb-4 flex gap-2">
        <label htmlFor="q" className="sr-only">Buscar peça</label>
        {soBaixo && <input type="hidden" name="f" value="baixo" />}
        <input id="q" name="q" defaultValue={q} placeholder="Buscar por descrição, código ou marca"
          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-500 sm:text-sm" />
      </form>

      {lista.length === 0 ? (
        <Vazio titulo={soBaixo ? "Nenhuma peça abaixo do mínimo" : q ? "Nenhuma peça encontrada" : "Nenhuma peça cadastrada"}>
          {!soBaixo && !q && editor && (
            <p className="mt-2 text-sm">Cadastre as peças em <Link href="/ajustes/pecas" className="font-medium text-marca-700 underline">Ajustes → Peças</Link>, com o estoque mínimo de cada uma.</p>
          )}
        </Vazio>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {lista.map((p) => {
            const baixo = abaixoDoMinimo(p);
            return (
              <li key={p.id}>
                <Link href={`/estoque/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.descricao}</p>
                    <p className="truncate text-sm text-slate-500">
                      {[p.codigo, p.marca].filter(Boolean).join(" · ") || "—"}
                      {Number(p.estoque_minimo) > 0 && ` · mínimo ${quantidade(p.estoque_minimo)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <p className={cx("min-w-12 text-right text-xl font-bold tabular-nums", baixo && "text-red-700")}>
                      {quantidade(p.estoque_atual)}
                      {baixo && <span className="sr-only"> (abaixo do mínimo, repor)</span>}
                    </p>
                    <span aria-hidden className="text-slate-400">›</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
