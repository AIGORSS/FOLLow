import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { numeroParaTexto } from "@/lib/orcamento";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { permissoesDe } from "@/lib/permissoes";
import { Cabecalho, Cartao } from "@/components/ui";
import { ExcluirCatalogo } from "@/components/catalogo";
import { FormServico } from "../form";

export const metadata: Metadata = { title: "Serviço" };

export default async function PaginaServico({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirPerfil();
  const editavel = podeEditarCadastros(perfil.papel);
  const precos = permissoesDe(perfil).precos;
  const novo = id === "novo";
  const { data: s } = novo ? { data: null } : await supabase.from("servicos_catalogo").select("*").eq("id", id).maybeSingle();
  if (!novo && !s) notFound();
  if (novo && !editavel) notFound();
  return (
    <>
      <Link href="/ajustes/servicos" className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">← Serviços</Link>
      <Cabecalho titulo={s?.nome ?? "Novo serviço"} />
      <Cartao>
        <FormServico id={s?.id ?? null} somenteLeitura={!editavel} travarPrecos={!novo && !precos} inicial={{
          nome: s?.nome ?? "", valor: numeroParaTexto(s?.valor), tempo_minutos: s?.tempo_minutos?.toString() ?? "",
          explicacao: s?.explicacao ?? "", grupo: s?.grupo ?? "", subgrupo: s?.subgrupo ?? "",
          ativo: s && !s.ativo ? "" : "on",
        }} />
      </Cartao>
      {s && editavel && precos && <div className="mt-6"><ExcluirCatalogo tabela="servicos_catalogo" id={s.id} rotulo="este serviço" /></div>}
    </>
  );
}
