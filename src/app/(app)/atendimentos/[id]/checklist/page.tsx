import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { carregarMidia } from "@/lib/midia";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Checklist } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { Alerta, Cabecalho, Placa } from "@/components/ui";
import { VisualizacaoChecklist } from "@/components/checklist/visualizacao";
import { EditorChecklist } from "./editor";

export const metadata: Metadata = { title: "Check-list" };

export default async function PaginaChecklist({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string }> }) {
  const { id } = await params;
  const tipo = (await searchParams).tipo === "saida" ? "saida" : "entrada";
  const { supabase, perfil } = await exigirPerfil();

  const { data: atendimento } = await supabase
    .from("atendimentos")
    .select("id, numero, clientes(nome), veiculos(placa, marca, modelo)")
    .eq("id", id)
    .maybeSingle();
  if (!atendimento) notFound();
  const { data } = await supabase.from("checklists").select("*").eq("atendimento_id", id).eq("tipo", tipo).maybeSingle();
  if (!data) notFound();

  const checklist = data as Checklist;
  if (checklist.finalizado_em) redirect(`/atendimentos/${id}`);

  const cliente = atendimento.clientes as unknown as { nome: string } | null;
  const veiculo = atendimento.veiculos as unknown as { placa: string; marca: string | null; modelo: string | null } | null;
  const midia = await carregarMidia(supabase, checklist.id, null);
  const editavel = podeEditarCadastros(perfil.papel);

  return (
    <>
      <Link href={`/atendimentos/${id}`} className="mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">
        ← Atendimento nº {atendimento.numero}
      </Link>
      <Cabecalho
        titulo={tipo === "saida" ? "Check-list de saída" : "Check-list de entrada"}
        descricao={[cliente?.nome, [veiculo?.marca, veiculo?.modelo].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}
        acoes={veiculo && <Placa valor={formatarPlaca(veiculo.placa)} />}
      />
      {editavel ? (
        <EditorChecklist checklist={checklist} fotosIniciais={midia.fotos} clienteNome={cliente?.nome ?? ""} />
      ) : (
        <>
          <div className="mb-4"><Alerta tipo="info">Rascunho em preenchimento pelo atendimento.</Alerta></div>
          <VisualizacaoChecklist dados={checklist} midia={midia} />
        </>
      )}
    </>
  );
}
