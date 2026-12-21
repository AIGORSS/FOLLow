import Link from "next/link";
import { consultaPlacaConfigurada } from "@/lib/placa-servico";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { Cabecalho, Cartao, Vazio } from "@/components/ui";
import { FormVeiculo } from "../form-veiculo";

export const metadata: Metadata = { title: "Novo veículo" };

export default async function NovoVeiculo({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/veiculos");
  const { cliente } = await searchParams;
  const { data: clientes } = await supabase.from("clientes").select("id, nome").order("nome").limit(1000);

  return (
    <>
      <Cabecalho titulo="Novo veículo" />
      {!clientes?.length ? (
        <Vazio titulo="Cadastre um cliente primeiro">
          Todo veículo pertence a um cliente.{" "}
          <Link href="/clientes/novo" className="font-semibold text-marca-700 hover:underline">Novo cliente</Link>
        </Vazio>
      ) : (
        <Cartao><FormVeiculo clientes={clientes} clienteId={cliente} consultaPlaca={consultaPlacaConfigurada() && !perfil.oficinas?.demo} /></Cartao>
      )}
    </>
  );
}
