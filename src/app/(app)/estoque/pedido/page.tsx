import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { abaixoDoMinimo, sugestaoReposicao, type PecaEstoque } from "@/lib/estoque";
import { Cabecalho, Vazio } from "@/components/ui";
import { PedidoFornecedor } from "./pedido";

export const metadata: Metadata = { title: "Pedido ao fornecedor" };

export default async function Pedido() {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/estoque");
  const [{ data: pecas }, { data: fornecedores }, { data: oficina }] = await Promise.all([
    supabase.from("pecas").select("id, descricao, codigo, marca, custo, estoque_atual, estoque_minimo").eq("ativo", true).gt("estoque_minimo", 0).order("descricao").limit(1000),
    supabase.from("fornecedores").select("id, nome, telefone").eq("ativo", true).order("nome"),
    supabase.from("oficinas").select("nome").maybeSingle(),
  ]);
  const itens = ((pecas ?? []) as PecaEstoque[]).filter(abaixoDoMinimo).map((p) => ({
    id: p.id, descricao: p.descricao, codigo: p.codigo, marca: p.marca,
    saldo: Number(p.estoque_atual), minimo: Number(p.estoque_minimo), sugestao: sugestaoReposicao(p),
  }));

  return (
    <>
      <Link href="/estoque" className="mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Estoque</Link>
      <Cabecalho titulo="Pedido ao fornecedor" descricao="Peças abaixo do mínimo, com a quantidade sugerida. Ajuste e envie pelo WhatsApp." />
      {itens.length === 0 ? (
        <Vazio titulo="Nada para repor">Todas as peças estão acima do estoque mínimo.</Vazio>
      ) : (
        <PedidoFornecedor
          itens={itens}
          oficina={oficina?.nome ?? "oficina"}
          fornecedores={(fornecedores ?? []).map((f) => ({ id: f.id as string, nome: f.nome as string, telefone: (f.telefone as string | null) ?? null }))}
        />
      )}
    </>
  );
}
