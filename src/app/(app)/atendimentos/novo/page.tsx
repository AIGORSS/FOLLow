import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { formatarTelefone, normalizarPlaca, validarPlaca } from "@/lib/validacao";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormNovoAtendimento } from "./form";
import { procurarPlaca } from "../actions";

export const metadata: Metadata = { title: "Novo atendimento" };

export default async function NovoAtendimento({ searchParams }: { searchParams: Promise<{ veiculo?: string; placa?: string; agendamento?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/atendimentos");
  const { veiculo, placa, agendamento } = await searchParams;

  const idAgendamento = agendamento && z.uuid().safeParse(agendamento).success ? agendamento : null;
  const [{ data: modelos }, { data: clientes }, { data: doVeiculo }, { data: ag }] = await Promise.all([
    supabase.from("checklist_modelos").select("id, nome, padrao, tipo_veiculo").order("nome"),
    supabase.from("clientes").select("id, nome, telefone").order("nome").limit(3000),
    veiculo ? supabase.from("veiculos").select("placa").eq("id", veiculo).maybeSingle() : Promise.resolve({ data: null }),
    idAgendamento
      ? supabase.from("agendamentos").select("id, nome, telefone, placa, veiculo_descricao, servico, observacoes, veiculos(placa)").eq("id", idAgendamento).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const doAgendamento = ag as unknown as {
    id: string; nome: string; telefone: string | null; placa: string | null; veiculo_descricao: string | null;
    servico: string; observacoes: string | null; veiculos: { placa: string } | null;
  } | null;

  // Vindo de um veículo (?veiculo=), de uma busca (?placa=) ou da agenda (?agendamento=), a placa já chega preenchida.
  const placaInicial = normalizarPlaca(doVeiculo?.placa ?? doAgendamento?.veiculos?.placa ?? doAgendamento?.placa ?? placa ?? "");
  const inicial = validarPlaca(placaInicial)
    ? { placa: placaInicial, veiculo: (await procurarPlaca(placaInicial)).veiculo }
    : undefined;
  const opcoesClientes = (clientes ?? []).map((c) => ({
    id: c.id as string,
    rotulo: [c.nome, formatarTelefone(c.telefone)].filter(Boolean).join(" — "),
  }));

  return (
    <>
      <Cabecalho titulo="Novo atendimento" descricao={doAgendamento ? `Chegada do agendamento de ${doAgendamento.nome}` : "Digite a placa: se o carro já veio antes, os dados aparecem sozinhos"} />
      <Cartao>
        <FormNovoAtendimento
          modelos={modelos ?? []}
          clientes={opcoesClientes}
          inicial={inicial ? { placa: inicial.placa, veiculo: inicial.veiculo } : undefined}
          agendamento={doAgendamento ? {
            id: doAgendamento.id,
            nome: doAgendamento.nome,
            telefone: formatarTelefone(doAgendamento.telefone),
            veiculo: doAgendamento.veiculo_descricao ?? "",
            relato: [doAgendamento.servico, doAgendamento.observacoes].filter(Boolean).join("\n"),
          } : undefined}
        />
      </Cartao>
    </>
  );
}
