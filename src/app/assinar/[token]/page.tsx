import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AvisoPrivacidade, CabecalhoPublico, FalarComOficina, carregarIdentidade, estiloMarca } from "@/components/publico";
import type { Avaria, ItemChecklist, Pertence } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { Alerta, Placa } from "@/components/ui";
import { VisualizacaoChecklist } from "@/components/checklist/visualizacao";
import { FormAssinaturaRemota } from "./form";

export const metadata: Metadata = {
  title: "Assinar check-list",
  robots: { index: false, follow: false },
};

type ParaAssinar = {
  oficina: { nome: string; telefone: string | null; endereco: string | null };
  atendimento: { numero: number; relato_cliente: string | null; token_publico: string };
  cliente: { nome: string };
  veiculo: { placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null };
  checklist: {
    tipo: "entrada" | "saida"; versao: string; assinado: boolean;
    km: number | null; combustivel: number | null; itens: ItemChecklist[]; avarias: Avaria[]; pertences: Pertence[];
    objetos: string | null; observacoes: string | null;
    assinatura_oficina?: string | null; assinatura_oficina_nome?: string | null;
    urls: { fotos: { url: string; legenda: string | null; referencia?: string | null }[]; assinatura: string | null } | null;
  };
};

export default async function AssinarChecklist({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("checklist_para_assinar", { p_token: token });
  if (!data) notFound();
  const d = data as ParaAssinar;
  const v = d.veiculo;
  const ck = d.checklist;
  const identidade = await carregarIdentidade(supabase, d.atendimento.token_publico);
  const saida = ck.tipo === "saida";

  return (
    <main style={estiloMarca(identidade?.cor)} className="mx-auto max-w-3xl px-4 py-6 pb-24">
      <CabecalhoPublico
        identidade={identidade}
        nomeReserva={d.oficina.nome}
        detalhe={[formatarTelefone(d.oficina.telefone), d.oficina.endereco].filter(Boolean).join(" · ")}
      />
      <h1 className="text-2xl font-bold tracking-tight">
        Check-list de {saida ? "saída" : "entrada"} · nº {d.atendimento.numero}
      </h1>
      <div className="mb-4 mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-700">
        <Placa valor={formatarPlaca(v.placa)} />
        <span>{[v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ")}</span>
      </div>

      {ck.assinado ? (
        <div className="flex flex-col gap-3">
          <Alerta tipo="sucesso">Check-list assinado. Obrigado! A oficina já foi avisada.</Alerta>
          {!saida && (
            <Link href={`/c/${d.atendimento.token_publico}`} className="font-semibold text-marca-700 underline">
              Ver o check-list assinado
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-600">
            Confira abaixo como o veículo foi registrado. Se estiver tudo certo, assine no final da página.
          </p>
          <a href="#assinar" className="mb-4 inline-block text-sm font-semibold text-marca-700 underline">Ir para a assinatura ↓</a>
          <VisualizacaoChecklist
            dados={{ ...ck, assinado_por: null, finalizado_em: null }}
            midia={{ fotos: ck.urls?.fotos ?? [], assinatura: null }}
          />
          {ck.assinatura_oficina && (
            <section className="mt-4 painel p-4">
              <h2 className="mb-1 text-sm font-semibold text-slate-700">Conferido pela oficina</h2>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ck.assinatura_oficina} alt={`Assinatura de ${ck.assinatura_oficina_nome ?? "responsável da oficina"}`} className="h-20 w-auto rounded bg-[#fff] p-1" />
              <p className="mt-1 border-t border-slate-300 pt-1 text-sm">{ck.assinatura_oficina_nome}</p>
            </section>
          )}
          <div className="mt-4">
            <FormAssinaturaRemota token={token} versao={ck.versao} nomeInicial={d.cliente.nome} saida={saida} />
          </div>
        </>
      )}

      {/* Na tela, o rodapé de privacidade já mostra a marca; este fica só na impressão. */}
      <footer className="mt-8 hidden text-center text-xs text-slate-500 print:block">Gerado pelo AutoSyn · gerenciamento de oficina</footer>
      <FalarComOficina telefone={identidade?.telefone ?? d.oficina.telefone}
        mensagem={`Olá! Sobre o check-list do veículo ${formatarPlaca(v.placa)} (atendimento nº ${d.atendimento.numero}): `} />
      <AvisoPrivacidade identidade={identidade} />
    </main>
  );
}
