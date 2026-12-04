import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { diaDe, horaDe, type Agendamento } from "@/lib/agenda";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormAgendamento } from "../form";
import { BotaoExcluir } from "./excluir";

export const metadata: Metadata = { title: "Editar agendamento" };

export default async function EditarAgendamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/agenda");
  const [{ data }, { data: mecanicos }] = await Promise.all([
    supabase.from("agendamentos").select("*").eq("id", id).maybeSingle(),
    supabase.from("perfis").select("id, nome").eq("ativo", true).eq("papel", "mecanico").order("nome"),
  ]);
  if (!data) notFound();
  const a = data as Agendamento;
  return (
    <>
      <Cabecalho titulo="Editar agendamento" descricao={`${a.nome} · ${a.servico}`} acoes={<BotaoExcluir id={a.id} dia={diaDe(a.inicio)} />} />
      <Cartao>
        <FormAgendamento
          mecanicos={(mecanicos ?? []) as { id: string; nome: string }[]}
          inicial={{
            id: a.id, nome: a.nome, telefone: a.telefone ?? "", placa: a.placa ?? "", veiculo_descricao: a.veiculo_descricao ?? "",
            servico: a.servico, observacoes: a.observacoes ?? "", data: diaDe(a.inicio), hora: horaDe(a.inicio),
            duracao_min: String(a.duracao_min), mecanico_id: a.mecanico_id ?? "", cliente_id: a.cliente_id ?? "", veiculo_id: a.veiculo_id ?? "",
          }}
        />
      </Cartao>
    </>
  );
}
