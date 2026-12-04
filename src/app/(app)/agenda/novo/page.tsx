import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirPerfil, podeEditarCadastros } from "@/lib/sessao";
import { hojeBrasilia } from "@/lib/relatorios";
import { normalizarPlaca } from "@/lib/validacao";
import { Cabecalho, Cartao } from "@/components/ui";
import { FormAgendamento } from "../form";

export const metadata: Metadata = { title: "Novo agendamento" };

export default async function NovoAgendamento({ searchParams }: { searchParams: Promise<{ dia?: string; placa?: string }> }) {
  const { supabase, perfil } = await exigirPerfil();
  if (!podeEditarCadastros(perfil.papel)) redirect("/agenda");
  const { dia, placa } = await searchParams;
  const { data: mecanicos } = await supabase.from("perfis").select("id, nome").eq("ativo", true).eq("papel", "mecanico").order("nome");
  const data = dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) && dia >= hojeBrasilia() ? dia : hojeBrasilia();
  return (
    <>
      <Cabecalho titulo="Novo agendamento" descricao="Marque o horário. Depois, mande a confirmação pelo WhatsApp com um toque." />
      <Cartao>
        <FormAgendamento inicial={{ data, placa: placa ? normalizarPlaca(placa) : undefined }} mecanicos={(mecanicos ?? []) as { id: string; nome: string }[]} />
      </Cartao>
    </>
  );
}
