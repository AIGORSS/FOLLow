import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { numeroParaTexto } from "@/lib/orcamento";
import { formatarNcm } from "@/lib/fiscal";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { permissoesDe } from "@/lib/permissoes";
import { Cabecalho, Cartao } from "@/components/ui";
import { ExcluirCatalogo } from "@/components/catalogo";
import { FormPeca } from "../form";

export const metadata: Metadata = { title: "Peça" };

export default async function PaginaPeca({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirPerfil();
  const editavel = podeEditarCadastros(perfil.papel);
  const precos = permissoesDe(perfil).precos;
  const novo = id === "novo";
  const [{ data: p }, { data: oficina }] = await Promise.all([
    novo ? Promise.resolve({ data: null }) : supabase.from("pecas").select("*").eq("id", id).maybeSingle(),
    supabase.from("oficinas").select("margem_pecas").eq("id", perfil.oficina_id).single(),
  ]);
  if (!novo && !p) notFound();
  if (novo && !editavel) notFound();
  return (
    <>
      <Link href="/ajustes/pecas" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Peças</Link>
      <Cabecalho titulo={p?.descricao ?? "Nova peça"} />
      <Cartao>
        <FormPeca id={p?.id ?? null} somenteLeitura={!editavel} travarPrecos={!novo && !precos} margem={numeroParaTexto(Number(oficina?.margem_pecas ?? 30), 0)} inicial={{
          descricao: p?.descricao ?? "", codigo: p?.codigo ?? "", marca: p?.marca ?? "",
          custo: numeroParaTexto(p?.custo), preco_venda: numeroParaTexto(p?.preco_venda),
          estoque_minimo: p?.estoque_minimo ? numeroParaTexto(p.estoque_minimo, 0) : "",
          ativo: p && !p.ativo ? "" : "on",
          ncm: formatarNcm(p?.ncm), cest: p?.cest ?? "", origem: p?.origem != null ? String(p.origem) : "",
          cfop: p?.cfop ?? "", cst_csosn: p?.cst_csosn ?? "", unidade: p?.unidade ?? "", gtin: p?.gtin ?? "",
        }} />
      </Cartao>
      {p && editavel && precos && <div className="mt-6"><ExcluirCatalogo tabela="pecas" id={p.id} rotulo="esta peça" /></div>}
    </>
  );
}
