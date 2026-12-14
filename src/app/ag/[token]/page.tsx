import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AvisoPrivacidade, CabecalhoPublico, FalarComOficina, carregarIdentidade, estiloMarca } from "@/components/publico";
import { diaDe, horaDe, nomeDia, type StatusAgendamento } from "@/lib/agenda";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { Placa } from "@/components/ui";
import { RespostaAgendamento } from "./resposta";
import { Icone } from "@/components/icone";

export const metadata: Metadata = { title: "Seu horário na oficina", robots: { index: false, follow: false } };

type Publico = {
  oficina: { nome: string; telefone: string | null; endereco: string | null; logo: string | null; cor: string | null; agenda: string | null };
  agendamento: {
    nome: string; servico: string; inicio: string; duracao_min: number; status: StatusAgendamento; placa: string | null; veiculo: string | null;
    origem: "equipe" | "online"; motivo: string | null;
  };
};

const SITUACAO: Record<StatusAgendamento, { titulo: string; texto: string; cor: string }> = {
  solicitado: { titulo: "Pedido enviado · aguardando a oficina", texto: "A oficina vai conferir a agenda e confirmar o seu horário. A resposta chega pelo WhatsApp e aparece aqui.", cor: "bg-amber-50 text-amber-900" },
  agendado: { titulo: "Aguardando sua confirmação", texto: "Confirme abaixo para garantirmos o seu horário.", cor: "bg-amber-50 text-amber-900" },
  confirmado: { titulo: "Horário confirmado ✓", texto: "Obrigado! Estamos esperando você.", cor: "bg-green-50 text-green-900" },
  chegou: { titulo: "Veículo recebido", texto: "Seu veículo já está com a gente.", cor: "bg-sky-50 text-sky-900" },
  faltou: { titulo: "Horário encerrado", texto: "Fale com a oficina para marcar um novo horário.", cor: "bg-slate-100 text-slate-800" },
  cancelado: { titulo: "Horário desmarcado", texto: "Quando quiser, fale com a oficina para marcar de novo.", cor: "bg-slate-100 text-slate-800" },
};

export default async function AgendamentoPublico({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("agendamento_publico", { p_token: token });
  if (!data) notFound();
  const { oficina, agendamento: a } = data as Publico;
  const identidade = await carregarIdentidade(supabase, token);
  const s = SITUACAO[a.status];
  const ativo = a.status === "solicitado" || a.status === "agendado" || a.status === "confirmado";
  const recusado = a.status === "cancelado" && a.origem === "online" && a.motivo;
  const passou = Date.parse(a.inicio) < new Date().getTime() - 2 * 3600 * 1000;

  return (
    <main style={estiloMarca(oficina.cor)} className="mx-auto max-w-lg px-4 py-6 pb-24">
      <CabecalhoPublico
        identidade={{ nome: oficina.nome, logo: oficina.logo, cor: oficina.cor, telefone: oficina.telefone }}
        nomeReserva={oficina.nome}
        detalhe={[formatarTelefone(oficina.telefone), oficina.endereco].filter(Boolean).join(" · ")}
      />
      <p className="mb-2 text-slate-600">Olá, {a.nome}!</p>
      <section className="mb-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{a.status === "solicitado" ? "Horário pedido" : "Seu horário"}</p>
        <p className="mt-1 text-2xl font-bold first-letter:uppercase">{nomeDia(diaDe(a.inicio), { weekday: "long", day: "2-digit", month: "long" })}</p>
        <p className="text-3xl font-bold tabular-nums text-marca-700">{horaDe(a.inicio)}</p>
        <p className="mt-3">{a.servico}</p>
        {(a.placa || a.veiculo) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {a.placa && <Placa valor={formatarPlaca(a.placa)} />}
            {a.veiculo}
          </div>
        )}
        {oficina.endereco && <p className="mt-3 flex items-start gap-1.5 text-sm text-slate-600"><Icone nome="local" className="mt-0.5 h-4 w-4" />{oficina.endereco}</p>}
      </section>

      <section className={`mb-4 rounded-xl px-5 py-4 ${s.cor}`} role="status">
        <p className="font-semibold">{recusado ? "Não foi possível atender neste horário" : s.titulo}</p>
        <p className="text-sm">{recusado ? a.motivo : s.texto}</p>
      </section>

      {ativo && !passou && <RespostaAgendamento token={token} confirmado={a.status === "confirmado"} pedido={a.status === "solicitado"} />}
      {!ativo && oficina.agenda && (
        <a href={`/agendar/${oficina.agenda}`} className="mt-2 inline-flex min-h-12 w-full items-center justify-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 font-semibold text-white hover:bg-marca-700">
          Escolher outro horário
        </a>
      )}

      <AvisoPrivacidade identidade={identidade} />
      <FalarComOficina telefone={oficina.telefone} mensagem={`Olá! Sobre o meu horário de ${nomeDia(diaDe(a.inicio), { day: "2-digit", month: "2-digit" })} às ${horaDe(a.inicio)}: `} />
    </main>
  );
}
