import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { itensPedido, type PecaEstoque } from "@/lib/estoque";
import { carregarPecasParaOs } from "@/lib/estoque-dados";
import { Cabecalho, Vazio } from "@/components/ui";
import { PedidoFornecedor } from "./pedido";

export const metadata: Metadata = { title: "Pedido ao fornecedor" };

export default async function Pedido() {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/estoque");
  const [{ data: pecas }, { data: fornecedores }, { data: oficina }, pedidas] = await Promise.all([
    supabase.from("pecas").select("id, descricao, codigo, marca, custo, estoque_atual, estoque_minimo").eq("ativo", true).order("descricao").limit(2000),
    supabase.from("fornecedores").select("id, nome, telefone").eq("ativo", true).order("nome"),
    supabase.from("oficinas").select("nome").maybeSingle(),
    carregarPecasParaOs(supabase),
  ]);
  // Abaixo do mínimo e o que falta para as OS em aberto (peça aprovada que ainda não chegou).
  const itens = itensPedido((pecas ?? []) as PecaEstoque[], pedidas);

  return (
    <>
      <Link href="/estoque" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Estoque</Link>
      <Cabecalho titulo="Pedido ao fornecedor" descricao="Peças abaixo do mínimo e peças aprovadas nas OS que faltam no estoque, com a quantidade sugerida. Ajuste e envie pelo WhatsApp." />
      {itens.length === 0 ? (
        <Vazio titulo="Nada para repor">As peças estão acima do mínimo e o estoque cobre as OS em aberto.</Vazio>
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
