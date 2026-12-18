import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { carregarMidia } from "@/lib/midia";
import { origemAtual } from "@/lib/origem";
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
    .select("id, numero, veiculo_id, clientes(nome), veiculos(placa, marca, modelo, km_atual)")
    .eq("id", id)
    .maybeSingle();
  if (!atendimento) notFound();
  const { data } = await supabase.from("checklists").select("*").eq("atendimento_id", id).eq("tipo", tipo).maybeSingle();
  if (!data) notFound();

  const checklist = data as Checklist;
  if (checklist.finalizado_em) redirect(`/atendimentos/${id}`);

  const cliente = atendimento.clientes as unknown as { nome: string } | null;
  const veiculo = atendimento.veiculos as unknown as { placa: string; marca: string | null; modelo: string | null; km_atual: number | null } | null;
  const midia = await carregarMidia(supabase, checklist.id, null);
  // Na saída: o check-list de entrada (para comparar) e as fotos dos pertences.
  let fotosEntrada: { id: string; url: string; referencia: string | null }[] = [];
  let entrada: Checklist | null = null;
  let avariasAnteriores: Checklist["avarias"] = [];
  if (tipo === "saida") {
    const { data: e } = await supabase.from("checklists").select("*").eq("atendimento_id", id).eq("tipo", "entrada").maybeSingle();
    entrada = (e as Checklist | null)?.finalizado_em ? (e as Checklist) : null;
  } else {
    // Na entrada: avarias da última visita deste veículo, para marcar como pré-existentes.
    const { data: anterior } = await supabase
      .from("checklists")
      .select("avarias, atendimentos!inner(veiculo_id)")
      .eq("tipo", "entrada")
      .eq("atendimentos.veiculo_id", atendimento.veiculo_id)
      .neq("atendimento_id", id)
      .not("finalizado_em", "is", null)
      .order("finalizado_em", { ascending: false })
      .limit(1)
      .maybeSingle();
    avariasAnteriores = (anterior?.avarias as Checklist["avarias"] | undefined) ?? [];
  }
  if (tipo === "saida" && checklist.pertences?.length) {
    if (entrada) {
      const { fotos } = await carregarMidia(supabase, entrada.id, null);
      fotosEntrada = fotos.map((f) => ({ id: f.id!, url: f.url, referencia: f.referencia ?? null })).filter((f) => f.referencia?.startsWith("pertence:"));
    }
  }
  const editavel = podeEditarCadastros(perfil.papel);

  return (
    <>
      <Link href={`/atendimentos/${id}`} className="alvo-toque mb-2 inline-block text-sm font-medium text-slate-600 hover:underline">
        ← Atendimento nº {atendimento.numero}
      </Link>
      <Cabecalho
        titulo={tipo === "saida" ? "Check-list de saída" : "Check-list de entrada"}
        descricao={[cliente?.nome, [veiculo?.marca, veiculo?.modelo].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}
        acoes={veiculo && <Placa valor={formatarPlaca(veiculo.placa)} />}
      />
      {editavel ? (
        <EditorChecklist
          checklist={checklist}
          fotosIniciais={midia.fotos}
          fotosEntrada={fotosEntrada}
          clienteNome={cliente?.nome ?? ""}
          placa={veiculo ? formatarPlaca(veiculo.placa) : null}
          atendimentoId={id}
          entrada={entrada && { km: entrada.km, combustivel: entrada.combustivel, itens: entrada.itens, avarias: entrada.avarias, pertences: entrada.pertences }}
          avariasAnteriores={avariasAnteriores}
          kmAnterior={tipo === "saida" ? (entrada?.km ?? veiculo?.km_atual ?? null) : (veiculo?.km_atual ?? null)}
          linkInicial={checklist.token_assinatura ? `${await origemAtual()}/assinar/${checklist.token_assinatura}` : null}
          responsavelNome={perfil.nome ?? ""}
        />
      ) : (
        <>
          <div className="mb-4"><Alerta tipo="info">Rascunho em preenchimento pelo atendimento.</Alerta></div>
          <VisualizacaoChecklist dados={checklist} midia={midia} />
        </>
      )}
    </>
  );
}
