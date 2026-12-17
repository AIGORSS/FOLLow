import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AvisoPrivacidade, CabecalhoPublico, FalarComOficina, carregarIdentidade, estiloMarca } from "@/components/publico";
import type { Avaria, ItemChecklist, Pertence } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { Alerta, Placa } from "@/components/ui";
import { VisualizacaoChecklist } from "@/components/checklist/visualizacao";
import { BotaoImprimir } from "./imprimir";

export const metadata: Metadata = {
  title: "Check-list de entrada",
  robots: { index: false, follow: false },
};

type Publico = {
  oficina: { nome: string; telefone: string | null; endereco: string | null };
  atendimento: { numero: number; criado_em: string; relato_cliente: string | null };
  cliente: { nome: string };
  veiculo: { placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null };
  checklist: {
    km: number | null; combustivel: number | null; itens: ItemChecklist[]; avarias: Avaria[]; pertences?: Pertence[];
    objetos: string | null; observacoes: string | null; assinado_por: string; finalizado_em: string; assinatura_remota?: boolean;
    iniciado_em?: string | null; responsavel?: string | null;
    assinatura_oficina?: string | null; assinatura_oficina_nome?: string | null; comentario_cliente?: string | null;
    urls: { fotos: { url: string; legenda: string | null; referencia?: string | null }[]; assinatura: string | null } | null;
  };
};

export default async function ChecklistPublico({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();

  const supabase = await createClient();
  const { data } = await supabase.rpc("checklist_publico", { p_token: token });
  if (!data) notFound();
  const d = data as Publico;
  const v = d.veiculo;
  const identidade = await carregarIdentidade(supabase, token);

  return (
    <main style={estiloMarca(identidade?.cor)} className="mx-auto max-w-3xl px-4 py-6 pb-24 print:max-w-none print:p-0 print:text-[12px]">
      <CabecalhoPublico
        identidade={identidade}
        nomeReserva={d.oficina.nome}
        detalhe={[formatarTelefone(d.oficina.telefone), d.oficina.endereco].filter(Boolean).join(" · ")}
        acoes={<BotaoImprimir />}
      />

      <h1 className="text-2xl font-bold tracking-tight">Check-list de entrada · nº {d.atendimento.numero}</h1>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-700">
        <Placa valor={formatarPlaca(v.placa)} />
        <span>{[v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ")}</span>
        <span>· Cliente: {d.cliente.nome}</span>
      </div>

      {d.atendimento.relato_cliente && (
        <section className="mb-4 painel p-4 print:border-0 print:p-0">
          <h2 className="mb-1 font-semibold">Relato do cliente</h2>
          <p className="whitespace-pre-line text-sm">{d.atendimento.relato_cliente}</p>
        </section>
      )}

      {!d.checklist.urls && (
        <div className="mb-4 print:hidden">
          <Alerta tipo="info">As fotos deste link expiraram. Peça à oficina um link atualizado.</Alerta>
        </div>
      )}

      <VisualizacaoChecklist
        dados={{ ...d.checklist, assinatura_oficina_dados: d.checklist.assinatura_oficina ?? null }}
        midia={{ fotos: d.checklist.urls?.fotos ?? [], assinatura: d.checklist.urls?.assinatura ?? null }}
      />

      {/* Na tela, o rodapé de privacidade já mostra a marca; este fica só na impressão. */}
      <footer className="mt-8 hidden text-center text-xs text-slate-500 print:block">Gerado pelo AutoSyn · gerenciamento de oficina</footer>
      <FalarComOficina telefone={identidade?.telefone ?? d.oficina.telefone} mensagem={`Olá! Sobre o check-list do veículo ${formatarPlaca(v.placa)} (atendimento nº ${d.atendimento.numero}): `} />
      <AvisoPrivacidade identidade={identidade} />
    </main>
  );
}
