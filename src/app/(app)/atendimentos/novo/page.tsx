import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { formatarTelefone, normalizarPlaca, validarPlaca } from "@/lib/validacao";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormNovoAtendimento } from "./form";
import { procurarPlaca } from "../actions";

export const metadata: Metadata = { title: "Novo atendimento" };

export default async function NovoAtendimento({ searchParams }: { searchParams: Promise<{ veiculo?: string; placa?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/atendimentos");
  const { veiculo, placa } = await searchParams;

  const [{ data: modelos }, { data: clientes }, { data: doVeiculo }] = await Promise.all([
    supabase.from("checklist_modelos").select("id, nome, padrao").order("nome"),
    supabase.from("clientes").select("id, nome, telefone").order("nome").limit(3000),
    veiculo ? supabase.from("veiculos").select("placa").eq("id", veiculo).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  // Vindo de um veículo (?veiculo=) ou de uma busca (?placa=), a placa já chega preenchida.
  const placaInicial = normalizarPlaca(doVeiculo?.placa ?? placa ?? "");
  const inicial = validarPlaca(placaInicial)
    ? { placa: placaInicial, veiculo: (await procurarPlaca(placaInicial)).veiculo }
    : undefined;
  const opcoesClientes = (clientes ?? []).map((c) => ({
    id: c.id as string,
    rotulo: [c.nome, formatarTelefone(c.telefone)].filter(Boolean).join(" — "),
  }));

  return (
    <>
      <Cabecalho titulo="Novo atendimento" descricao="Digite a placa: se o carro já veio antes, os dados aparecem sozinhos" />
      <Cartao>
        <FormNovoAtendimento modelos={modelos ?? []} clientes={opcoesClientes} inicial={inicial ? { placa: inicial.placa, veiculo: inicial.veiculo } : undefined} />
      </Cartao>
    </>
  );
}
