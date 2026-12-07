import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { MODELOS_PRONTOS, itensModeloParaTexto, textoParaItensModelo } from "@/lib/checklist";
import { exigirPerfil } from "@/lib/sessao";
import type { ModeloChecklist } from "@/lib/tipos";
import { Cabecalho, Cartao } from "@/components/ui";
import { ExcluirModelo, FormModelo } from "../form";

export const metadata: Metadata = { title: "Modelo de check-list" };

export default async function PaginaModelo({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ pronto?: string }> }) {
  const { id } = await params;
  const { pronto: idPronto } = await searchParams;
  const pronto = MODELOS_PRONTOS.find((m) => m.id === idPronto);
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");

  if (id === "novo" && pronto) {
    return (
      <>
        <Cabecalho titulo={`Novo modelo: ${pronto.nome}`} descricao="Modelo pronto; ajuste os itens como preferir e salve" />
        <Cartao>
          <FormModelo id={null} inicial={{ nome: pronto.nome, itens: itensModeloParaTexto(textoParaItensModelo(pronto.texto)), padrao: "" }} />
        </Cartao>
      </>
    );
  }

  if (id === "novo") {
    const { data: padrao } = await supabase.from("checklist_modelos").select("itens").eq("padrao", true).maybeSingle();
    return (
      <>
        <Cabecalho titulo="Novo modelo" descricao="Começa com os itens do modelo padrão; ajuste à vontade" />
        <Cartao>
          <FormModelo id={null} inicial={{ nome: "", itens: itensModeloParaTexto((padrao?.itens ?? []) as ModeloChecklist["itens"]), padrao: "" }} />
        </Cartao>
      </>
    );
  }

  const { data } = await supabase.from("checklist_modelos").select("id, nome, itens, padrao").eq("id", id).maybeSingle();
  if (!data) notFound();
  const m = data as ModeloChecklist;
  return (
    <>
      <Cabecalho titulo={m.nome} descricao={`${m.itens.length} itens`} />
      <Cartao>
        <FormModelo id={m.id} inicial={{ nome: m.nome, itens: itensModeloParaTexto(m.itens), padrao: m.padrao ? "on" : "" }} />
      </Cartao>
      {!m.padrao && <div className="mt-6"><ExcluirModelo id={m.id} /></div>}
    </>
  );
}
