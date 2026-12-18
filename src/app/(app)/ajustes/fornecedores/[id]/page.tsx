import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { formatarTelefone } from "@/lib/validacao";
import { Cabecalho, Cartao } from "@/components/ui";
import { ExcluirCatalogo } from "@/components/catalogo";
import { FormFornecedor } from "../form";

export const metadata: Metadata = { title: "Fornecedor" };

export default async function PaginaFornecedor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirPerfil();
  const editavel = podeEditarCadastros(perfil.papel);
  const novo = id === "novo";
  const { data: f } = novo ? { data: null } : await supabase.from("fornecedores").select("*").eq("id", id).maybeSingle();
  if (!novo && !f) notFound();
  if (novo && !editavel) notFound();
  return (
    <>
      <Link href="/ajustes/fornecedores" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Fornecedores</Link>
      <Cabecalho titulo={f?.nome ?? "Novo fornecedor"} />
      <Cartao>
        <FormFornecedor id={f?.id ?? null} somenteLeitura={!editavel} inicial={{
          nome: f?.nome ?? "", contato: f?.contato ?? "", telefone: formatarTelefone(f?.telefone), email: f?.email ?? "",
          prazo_medio_dias: f?.prazo_medio_dias?.toString() ?? "", observacoes: f?.observacoes ?? "",
          ativo: f && !f.ativo ? "" : "on",
        }} />
      </Cartao>
      {f && editavel && <div className="mt-6"><ExcluirCatalogo tabela="fornecedores" id={f.id} rotulo="este fornecedor" /></div>}
    </>
  );
}
