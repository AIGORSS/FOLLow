import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { AvisoPrivacidade, CabecalhoPublico, FalarComOficina, estiloMarca } from "@/components/publico";
import { LINK_AGENDA_VALIDO } from "@/lib/agenda";
import { formatarTelefone } from "@/lib/validacao";
import { PedidoHorario } from "./pedido";

export type AgendaPublica = {
  oficina: { id: string; nome: string; logo: string | null; cor: string | null; telefone: string | null; endereco: string | null; retencao_midia_meses: number };
  tipos: string[];
  aviso: string | null;
  duracao_min: number;
  dias: { dia: string; livres: number }[];
};

const carregar = cache(async (link: string): Promise<AgendaPublica | null> => {
  const l = link.toLowerCase();
  if (!LINK_AGENDA_VALIDO.test(l)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("agenda_publica", { p_link: l });
  return (data as AgendaPublica | null) ?? null;
});

export async function generateMetadata({ params }: { params: Promise<{ link: string }> }): Promise<Metadata> {
  const agenda = await carregar((await params).link);
  if (!agenda) return { title: "Agendar horário", robots: { index: false } };
  return {
    title: `Agendar horário · ${agenda.oficina.nome}`,
    description: `Peça um horário na ${agenda.oficina.nome}: escolha o dia, o horário livre e a oficina confirma pelo WhatsApp.`,
  };
}

export default async function Agendar({ params }: { params: Promise<{ link: string }> }) {
  const { link } = await params;
  const agenda = await carregar(link);
  if (!agenda) notFound();
  const { oficina } = agenda;

  return (
    <main style={estiloMarca(oficina.cor)} className="mx-auto max-w-lg px-4 py-6 pb-24">
      <CabecalhoPublico
        identidade={{ nome: oficina.nome, logo: oficina.logo, cor: oficina.cor, telefone: oficina.telefone }}
        nomeReserva={oficina.nome}
        detalhe={[formatarTelefone(oficina.telefone), oficina.endereco].filter(Boolean).join(" · ")}
      />
      <h1 className="text-2xl font-bold">Agende seu horário</h1>
      <p className="mt-1 text-slate-600">
        Escolha o atendimento, o dia e um horário livre. A oficina confirma o pedido e você recebe a resposta pelo WhatsApp.
      </p>
      {agenda.aviso && <p className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">{agenda.aviso}</p>}

      <PedidoHorario link={link.toLowerCase()} agenda={agenda} />

      <AvisoPrivacidade identidade={{ id: oficina.id, nome: oficina.nome, logo: oficina.logo, cor: oficina.cor, telefone: oficina.telefone, retencao_midia_meses: oficina.retencao_midia_meses }} />
      <FalarComOficina telefone={oficina.telefone} mensagem="Olá! Gostaria de marcar um horário: " />
    </main>
  );
}
