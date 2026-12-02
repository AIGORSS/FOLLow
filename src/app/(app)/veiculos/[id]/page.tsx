import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import type { Veiculo } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { BotaoLink, Cabecalho, Cartao } from "@/components/ui";
import { ExcluirVeiculo, FormVeiculo } from "../form-veiculo";

export const metadata: Metadata = { title: "Veículo" };

export default async function DetalheVeiculo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await exigirPerfil();
  const { data } = await supabase.from("veiculos").select("*, clientes(id, nome)").eq("id", id).maybeSingle();
  if (!data) notFound();

  const veiculo = data as Veiculo & { clientes: { id: string; nome: string } | null };
  const editavel = podeEditarCadastros(perfil.papel);
  const { data: clientes } = editavel
    ? await supabase.from("clientes").select("id, nome").order("nome").limit(1000)
    : { data: veiculo.clientes ? [veiculo.clientes] : [] };

  return (
    <>
      <Cabecalho
        titulo={formatarPlaca(veiculo.placa)}
        descricao={[veiculo.marca, veiculo.modelo, veiculo.ano].filter(Boolean).join(" ") || undefined}
        acoes={veiculo.clientes && (
          <BotaoLink variante="secundario" href={`/clientes/${veiculo.clientes.id}`}>Ver cliente</BotaoLink>
        )}
      />
      <Cartao>
        <FormVeiculo veiculo={veiculo} clientes={clientes ?? []} somenteLeitura={!editavel} />
      </Cartao>
      {editavel && <div className="mt-6"><ExcluirVeiculo id={veiculo.id} /></div>}
    </>
  );
}
