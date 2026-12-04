import Link from "next/link";
import type { Metadata } from "next";
import { moeda, precoComMargem } from "@/lib/orcamento";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { limparBusca } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Etiqueta, Vazio } from "@/components/ui";

export const metadata: Metadata = { title: "Peças" };

export default async function PaginaPecas({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const q = limparBusca((await searchParams).q);
  let consulta = supabase.from("pecas").select("id, codigo, descricao, marca, custo, preco_venda, ativo").order("descricao").limit(200);
  if (q) consulta = consulta.or(`descricao.ilike.%${q}%,codigo.ilike.%${q}%,marca.ilike.%${q}%`);
  const [{ data }, { data: oficina }] = await Promise.all([
    consulta,
    supabase.from("oficinas").select("margem_pecas").eq("id", perfil.oficina_id).single(),
  ]);
  const margem = Number(oficina?.margem_pecas ?? 30);
  const itens = data ?? [];
  return (
    <>
      <Link href="/ajustes" className="mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Ajustes</Link>
      <Cabecalho titulo="Peças" descricao={`Custo e preço de venda. Margem padrão: ${margem}%`}
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/ajustes/pecas/novo">Nova peça</BotaoLink>} />
      <form role="search" className="mb-4">
        <label htmlFor="q" className="sr-only">Buscar</label>
        <input id="q" name="q" defaultValue={q} placeholder="Buscar por descrição, código ou marca"
          className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-500 sm:text-sm" />
      </form>
      {itens.length === 0 ? <Vazio titulo={q ? "Nenhuma peça encontrada" : "Nenhuma peça cadastrada"} /> : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {itens.map((p) => (
            <li key={p.id}>
              <Link href={`/ajustes/pecas/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.descricao}</p>
                  <p className="truncate text-sm text-slate-500">{[p.codigo, p.marca].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-right">
                  {!p.ativo && <Etiqueta>Inativa</Etiqueta>}
                  <div>
                    <p className="font-semibold tabular-nums">{moeda(p.preco_venda ?? precoComMargem(p.custo, margem))}</p>
                    <p className="text-xs text-slate-500 tabular-nums">custo {moeda(p.custo)}</p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
