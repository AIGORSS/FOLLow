import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { formatarPlaca } from "@/lib/validacao";
import { Cabecalho, Cartao, Vazio } from "@/components/ui";
import { FormNovoAtendimento } from "./form";

export const metadata: Metadata = { title: "Novo atendimento" };

export default async function NovoAtendimento({ searchParams }: { searchParams: Promise<{ veiculo?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/atendimentos");
  const { veiculo } = await searchParams;

  const [{ data: veiculos }, { data: modelos }] = await Promise.all([
    supabase.from("veiculos").select("id, placa, marca, modelo, clientes(nome)").order("placa").limit(2000),
    supabase.from("checklist_modelos").select("id, nome, padrao").order("nome"),
  ]);

  const opcoes = (veiculos ?? []).map((v) => {
    const cliente = v.clientes as unknown as { nome: string } | null;
    return {
      id: v.id as string,
      rotulo: [formatarPlaca(v.placa), [v.marca, v.modelo].filter(Boolean).join(" "), cliente?.nome].filter(Boolean).join(" — "),
    };
  });

  return (
    <>
      <Cabecalho titulo="Novo atendimento" descricao="Recepção do veículo: escolha o carro e faça o check-list de entrada" />
      {opcoes.length === 0 ? (
        <Vazio titulo="Nenhum veículo cadastrado">
          <Link href="/clientes/novo" className="font-semibold text-marca-700 hover:underline">Cadastre o cliente e o veículo</Link> primeiro.
        </Vazio>
      ) : (
        <Cartao>
          <FormNovoAtendimento veiculos={opcoes} modelos={modelos ?? []} veiculoId={veiculo} />
          <p className="mt-4 text-sm text-slate-600">
            Carro novo na oficina?{" "}
            <Link href="/veiculos/novo" className="font-semibold text-marca-700 hover:underline">Cadastrar veículo</Link>
          </p>
        </Cartao>
      )}
    </>
  );
}
