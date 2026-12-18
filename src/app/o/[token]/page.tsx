import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AvisoPrivacidade, CabecalhoPublico, FalarComOficina, carregarIdentidade, estiloMarca } from "@/components/publico";
import { moeda, type Prioridade, type StatusOrcamento, type TipoItem } from "@/lib/orcamento";
import { formatarDocumento, formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { Alerta, Placa } from "@/components/ui";
import { VisualizacaoOrcamento } from "@/components/orcamento/visualizacao";
import { BotaoImprimir } from "@/app/c/[token]/imprimir";
import { Aprovacao } from "./aprovacao";

export const metadata: Metadata = {
  title: "Orçamento",
  robots: { index: false, follow: false },
};

export type OrcamentoPublico = {
  oficina: { nome: string; telefone: string | null; endereco: string | null; cnpj: string | null; email: string | null };
  atendimento: { numero: number; relato_cliente: string | null };
  cliente: { nome: string };
  veiculo: { placa: string; marca: string | null; modelo: string | null; ano: number | null; cor: string | null };
  orcamento: {
    versao: number; complementar: boolean; status: StatusOrcamento; validade: string | null; vencido: boolean;
    desconto: number; observacoes: string | null; total_servicos: number; total_pecas: number; total: number;
    total_aprovado: number | null; enviado_em: string | null; respondido_em: string | null;
    resposta_nome: string | null; motivo_recusa: string | null;
  };
  itens: {
    id: string; tipo: TipoItem; descricao: string; quantidade: number; preco_unitario: number; desconto: number;
    prioridade: Prioridade; prazo_dias: number | null; aprovado: boolean | null; explicacao?: string | null;
    justificativa?: string | null; foto_path?: string | null; lembrar_depois?: boolean; fotoUrl?: string | null;
  }[];
};

const data = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR");
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function OrcamentoPublicoPagina({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();
  const supabase = await createClient();
  const { data: bruto } = await supabase.rpc("orcamento_publico", { p_token: token });
  if (!bruto) notFound();
  const d = bruto as OrcamentoPublico;
  // Fotos do diagnóstico: o cliente (sem login) só lê as de itens de orçamento já enviado.
  const caminhos = d.itens.map((i) => i.foto_path).filter((p): p is string => Boolean(p));
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("checklists").createSignedUrls(caminhos, 3600)
    : { data: [] };
  d.itens = d.itens.map((i) => ({ ...i, fotoUrl: i.foto_path ? assinadas?.find((a) => a.path === i.foto_path)?.signedUrl ?? null : null }));
  const o = d.orcamento;
  const v = d.veiculo;
  const respondido = ["aprovado", "aprovado_parcial", "recusado"].includes(o.status);
  const totais = { servicos: o.total_servicos, pecas: o.total_pecas, total: o.total, aprovado: o.total_aprovado };
  const contato = [formatarTelefone(d.oficina.telefone), d.oficina.email].filter(Boolean).join(" · ");
  const identidade = await carregarIdentidade(supabase, token);
  const aberto = o.status === "enviado" && !o.vencido;

  return (
    <main style={estiloMarca(identidade?.cor)} className={`mx-auto max-w-3xl px-4 py-6 print:max-w-none print:p-0 print:text-[12px] ${aberto ? "pb-28" : "pb-24"}`}>
      <CabecalhoPublico
        identidade={identidade}
        nomeReserva={d.oficina.nome}
        detalhe={[d.oficina.cnpj && `CNPJ ${formatarDocumento(d.oficina.cnpj)}`, contato, d.oficina.endereco].filter(Boolean).join(" · ")}
        acoes={<BotaoImprimir />}
      />

      <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
        {o.complementar ? "Orçamento complementar" : "Orçamento"} · atendimento nº {d.atendimento.numero}
        {o.versao > 1 && <span className="text-base font-medium text-slate-500"> (versão {o.versao})</span>}
      </h1>
      <div className="mb-2 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
        <Placa valor={formatarPlaca(v.placa)} />
        <span>{[v.marca, v.modelo, v.ano, v.cor].filter(Boolean).join(" · ")}</span>
        <span className="w-full sm:w-auto">Cliente: {d.cliente.nome}</span>
      </div>
      <p className="mb-6 text-sm text-slate-600">
        {o.enviado_em && `Emitido em ${dataHora(o.enviado_em)}`}
        {o.validade && ` · válido até ${data(o.validade)}`}
      </p>

      {o.status === "substituido" && (
        <div className="mb-4"><Alerta tipo="info">Este orçamento foi atualizado pela oficina. Peça o link da versão mais recente.</Alerta></div>
      )}
      {o.status === "enviado" && o.vencido && (
        <div className="mb-4"><Alerta tipo="info">Este orçamento venceu em {data(o.validade!)}. Fale com a oficina para receber valores atualizados.</Alerta></div>
      )}
      {respondido && (
        <div className="mb-4">
          <Alerta tipo={o.status === "recusado" ? "info" : "sucesso"}>
            {o.status === "recusado"
              ? `Orçamento recusado por ${o.resposta_nome} em ${dataHora(o.respondido_em!)}.`
              : `${o.status === "aprovado" ? "Orçamento aprovado" : "Orçamento aprovado em parte"} por ${o.resposta_nome} em ${dataHora(o.respondido_em!)}` +
                ` · total aprovado ${moeda(o.total_aprovado)}. A oficina já foi avisada.`}
          </Alerta>
        </div>
      )}

      {d.atendimento.relato_cliente && (
        <section className="mb-4 painel p-4 print:border-0 print:p-0">
          <h2 className="mb-1 font-semibold">O que você relatou</h2>
          <p className="whitespace-pre-line text-sm">{d.atendimento.relato_cliente}</p>
        </section>
      )}

      {aberto ? (
        <Aprovacao token={token} dados={d} />
      ) : (
        <VisualizacaoOrcamento itens={d.itens} desconto={o.desconto} totais={totais} observacoes={o.observacoes} mostrarResposta={respondido} />
      )}

      {/* Na tela, o rodapé de privacidade já mostra a marca; este fica só na impressão. */}
      <footer className="mt-8 hidden text-center text-xs text-slate-500 print:block">Gerado pelo AutoSyn · gerenciamento de oficina</footer>
      <FalarComOficina
        telefone={identidade?.telefone ?? d.oficina.telefone}
        acima={aberto}
        mensagem={`Olá! Tenho uma dúvida sobre o orçamento do veículo ${formatarPlaca(v.placa)} (atendimento nº ${d.atendimento.numero}): `}
      />
      <AvisoPrivacidade identidade={identidade} />
    </main>
  );
}
