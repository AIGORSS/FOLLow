import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { MODELOS_PRONTOS, incluirMedicoesRecomendadas, itensModeloParaTexto, textoParaItensModelo } from "@/lib/checklist";
import { exigirPerfil } from "@/lib/sessao";
import type { ModeloChecklist } from "@/lib/tipos";
import { Alerta, Cabecalho, Cartao } from "@/components/ui";
import { ExcluirModelo, FormModelo } from "../form";

export const metadata: Metadata = { title: "Modelo de check-list" };

export default async function PaginaModelo({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ pronto?: string; medicoes?: string }> }) {
  const { id } = await params;
  const { pronto: idPronto, medicoes } = await searchParams;
  const pronto = MODELOS_PRONTOS.find((m) => m.id === idPronto);
  const { supabase, perfil } = await exigirPerfil();
  if (perfil.papel !== "admin") redirect("/ajustes");

  if (id === "novo" && pronto) {
    return (
      <>
        <Cabecalho titulo={`Novo modelo: ${pronto.nome}`} descricao="Modelo pronto; ajuste os itens como preferir e salve" />
        <Cartao>
          <FormModelo id={null} inicial={{ nome: pronto.nome, itens: itensModeloParaTexto(textoParaItensModelo(pronto.texto)), padrao: "", tipo_veiculo: pronto.tipo_veiculo ?? "" }} />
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

  const { data } = await supabase.from("checklist_modelos").select("id, nome, itens, padrao, tipo_veiculo").eq("id", id).maybeSingle();
  if (!data) notFound();
  const m = data as ModeloChecklist;
  const recomendadas = incluirMedicoesRecomendadas(m.itens);
  const aplicar = medicoes === "1" && recomendadas.incluidas > 0;
  return (
    <>
      <Cabecalho titulo={m.nome} descricao={`${m.itens.length} itens`} />
      {aplicar ? (
        <div className="mb-4">
          <Alerta tipo="info">
            {recomendadas.incluidas} medição(ões) incluída(s) abaixo: sulco dos pneus (mm), tensão da bateria (V) e calibragem (psi).
            Confira e toque em Salvar modelo. Com a medida, a situação do item é marcada sozinha.
          </Alerta>
        </div>
      ) : recomendadas.incluidas > 0 && (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-marca-200 bg-marca-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-700">
            Meça em vez de só marcar: sulco dos pneus, bateria e calibragem. O item fica em Atenção ou Problema sozinho
            quando a medida passa do limite.
          </p>
          <Link href={`/ajustes/modelos/${m.id}?medicoes=1`} className="botao-3d botao-3d-primario inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white">
            Incluir medições
          </Link>
        </div>
      )}
      <Cartao>
        <FormModelo
          key={aplicar ? "medicoes" : "original"}
          id={m.id}
          inicial={{ nome: m.nome, itens: itensModeloParaTexto(aplicar ? recomendadas.itens : m.itens), padrao: m.padrao ? "on" : "", tipo_veiculo: m.tipo_veiculo ?? "" }}
        />
      </Cartao>
      {!m.padrao && <div className="mt-6"><ExcluirModelo id={m.id} /></div>}
    </>
  );
}
