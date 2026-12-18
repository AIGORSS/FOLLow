import Link from "next/link";
import type { Metadata } from "next";
import { moeda, precoComMargem } from "@/lib/orcamento";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { limparBusca } from "@/lib/validacao";
import { pendenciasPeca } from "@/lib/fiscal";
import { BotaoLink, Cabecalho, Etiqueta, IconeLinha, Vazio } from "@/components/ui";
import { Icone } from "@/components/icone";

export const metadata: Metadata = { title: "Peças" };

export default async function PaginaPecas({ searchParams }: { searchParams: Promise<{ q?: string; fiscal?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  const sp = await searchParams;
  const q = limparBusca(sp.q);
  const soPendentes = sp.fiscal === "pendente";
  let consulta = supabase.from("pecas").select("id, codigo, descricao, marca, custo, preco_venda, ativo, ncm, origem").order("descricao").limit(200);
  if (soPendentes) consulta = consulta.eq("ativo", true).or("ncm.is.null,origem.is.null");
  if (q) consulta = consulta.or(`descricao.ilike.%${q}%,codigo.ilike.%${q}%,marca.ilike.%${q}%`);
  const [{ data }, { data: oficina }, { count: comFiscal }] = await Promise.all([
    consulta,
    supabase.from("oficinas").select("margem_pecas").eq("id", perfil.oficina_id).single(),
    supabase.from("fiscal_oficinas").select("oficina_id", { count: "exact", head: true }),
  ]);
  // A etiqueta fiscal só aparece depois que a oficina começa a preencher os dados fiscais.
  const marcarFiscal = soPendentes || (comFiscal ?? 0) > 0;
  const margem = Number(oficina?.margem_pecas ?? 30);
  const itens = data ?? [];
  return (
    <>
      <Link href="/ajustes" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Ajustes</Link>
      <Cabecalho titulo="Peças" descricao={`Custo e preço de venda. Margem padrão: ${margem}%`}
        acoes={podeEditarCadastros(perfil.papel) && <BotaoLink href="/ajustes/pecas/novo">Nova peça</BotaoLink>} />
      {soPendentes && (
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">
          Mostrando só as peças ativas sem NCM ou origem (necessários para a nota de peças).
          <Link href="/ajustes/pecas" className="font-semibold text-marca-700 hover:underline">Ver todas</Link>
        </p>
      )}
      <form role="search" className="mb-4">
        {soPendentes && <input type="hidden" name="fiscal" value="pendente" />}
        <label htmlFor="q" className="sr-only">Buscar</label>
        <span className="relative block">
          <Icone nome="busca" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Buscar por descrição, código ou marca"
            className="min-h-11 w-full campo-moderno pl-9 pr-3 text-base sm:text-sm" />
        </span>
      </form>
      {itens.length === 0 ? <Vazio titulo={soPendentes && !q ? "Todas as peças ativas têm NCM e origem" : q ? "Nenhuma peça encontrada" : "Nenhuma peça cadastrada"} /> : (
        <ul className="divide-y divide-slate-100 overflow-hidden painel">
          {itens.map((p) => (
            <li key={p.id}>
              <Link href={`/ajustes/pecas/${p.id}`} className="linha-lista">
                <IconeLinha icone="peca" tom="marca" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.descricao}</p>
                  <p className="truncate text-sm text-slate-500">{[p.codigo, p.marca].filter(Boolean).join(" · ") || "—"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 text-right">
                  {!p.ativo && <Etiqueta>Inativa</Etiqueta>}
                  {marcarFiscal && p.ativo && pendenciasPeca(p).length > 0 && <span className="hidden sm:inline"><Etiqueta cor="laranja">Sem dados fiscais</Etiqueta></span>}
                  <div>
                    <p className="font-semibold tabular-nums">{moeda(p.preco_venda ?? precoComMargem(p.custo, margem))}</p>
                    <p className="text-xs text-slate-500 tabular-nums">custo {moeda(p.custo)}</p>
                  </div>
                </div>
                <Icone nome="seta" className="seta-linha" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
