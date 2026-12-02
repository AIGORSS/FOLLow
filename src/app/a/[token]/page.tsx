import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ETAPAS_CLIENTE, dataHora, etapaCliente } from "@/lib/os";
import { NOMES_STATUS, type StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone, somenteDigitos } from "@/lib/validacao";
import { Placa } from "@/components/ui";
import { Recarregar } from "./recarregar";

export const metadata: Metadata = {
  title: "Acompanhe seu veículo",
  robots: { index: false, follow: false },
};

type Publico = {
  oficina: { nome: string; telefone: string | null; endereco: string | null };
  atendimento: {
    numero: number; status: StatusAtendimento; criado_em: string; previsao_entrega: string | null;
    entregue_em: string | null; garantia_ate: string | null; relato_cliente: string | null;
  };
  cliente: { nome: string };
  veiculo: { placa: string; marca: string | null; modelo: string | null; cor: string | null };
  checklist_entrada: boolean;
  orcamento_pendente: string | null;
  tarefas: { descricao: string; tipo: "servico" | "peca"; status: string }[];
  eventos: { tipo: "status" | "comentario" | "foto"; status: StatusAtendimento | null; texto: string | null; foto_path: string | null; criado_em: string }[];
};

const MENSAGENS: Partial<Record<StatusAtendimento, string>> = {
  recebido: "Recebemos seu veículo. Em breve começamos o diagnóstico.",
  em_diagnostico: "Estamos avaliando o veículo para preparar o orçamento.",
  aguardando_aprovacao: "O orçamento está pronto e aguarda a sua aprovação.",
  aguardando_pecas: "Serviço aprovado. Estamos aguardando a chegada das peças.",
  em_execucao: "Nossa equipe está trabalhando no seu veículo.",
  controle_qualidade: "Serviço concluído. Estamos fazendo a revisão final.",
  pronto: "Seu veículo está pronto para retirada!",
  entregue: "Veículo entregue. Obrigado pela confiança!",
  cancelado: "Este atendimento foi cancelado.",
};

export default async function Acompanhamento({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();
  const supabase = await createClient();
  const { data } = await supabase.rpc("acompanhamento_publico", { p_token: token });
  if (!data) notFound();
  const d = data as Publico;
  const a = d.atendimento;

  const caminhos = d.eventos.map((e) => e.foto_path).filter((p): p is string => Boolean(p));
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("checklists").createSignedUrls(caminhos, 3600)
    : { data: [] };
  const urlDe = (p: string | null) => (p ? assinadas?.find((s) => s.path === p)?.signedUrl ?? null : null);

  const etapa = etapaCliente(a.status);
  const servicos = d.tarefas.filter((t) => t.tipo === "servico");
  const concluidos = servicos.filter((t) => t.status === "concluida").length;
  const tel = somenteDigitos(d.oficina.telefone ?? "");

  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <Recarregar segundos={60} />
      <header className="mb-6 border-b border-slate-200 pb-4">
        <p className="text-xl font-bold">{d.oficina.nome}</p>
        <p className="text-sm text-slate-600">{[formatarTelefone(d.oficina.telefone), d.oficina.endereco].filter(Boolean).join(" · ")}</p>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Placa valor={formatarPlaca(d.veiculo.placa)} />
        <span className="text-sm text-slate-700">{[d.veiculo.marca, d.veiculo.modelo, d.veiculo.cor].filter(Boolean).join(" · ")}</span>
        <span className="text-sm text-slate-500">· Atendimento nº {a.numero}</span>
      </div>

      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Situação atual</p>
        <h1 className="mt-1 text-2xl font-bold">{NOMES_STATUS[a.status]}</h1>
        <p className="mt-1 text-slate-700">{MENSAGENS[a.status]}</p>
        {a.previsao_entrega && !["entregue", "cancelado"].includes(a.status) && (
          <p className="mt-2 text-sm">Previsão de entrega: <strong>{dataHora(a.previsao_entrega)}</strong></p>
        )}
        {a.garantia_ate && (
          <p className="mt-2 text-sm">Garantia do serviço até <strong>{new Date(`${a.garantia_ate}T12:00:00`).toLocaleDateString("pt-BR")}</strong></p>
        )}
        {d.orcamento_pendente && (
          <Link href={`/o/${d.orcamento_pendente}`} className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-700">
            Ver e aprovar o orçamento
          </Link>
        )}

        {etapa >= 0 && (
          <ol className="mt-5 grid grid-cols-6 gap-1" aria-label="Etapas do serviço">
            {ETAPAS_CLIENTE.map((e, i) => (
              <li key={e.rotulo} className="min-w-0 break-words" aria-current={i === etapa ? "step" : undefined}>
                <div className={`h-2 rounded-full ${i <= etapa ? "bg-marca-600" : "bg-slate-200"}`} />
                <p className={`mt-1 text-[11px] leading-tight ${i === etapa ? "font-semibold text-slate-900" : "text-slate-500"}`}>{e.rotulo}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {servicos.length > 0 && (
        <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-semibold">Serviços aprovados · {concluidos} de {servicos.length} concluídos</h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {servicos.map((t, i) => (
              <li key={i} className="flex items-center gap-2">
                <span aria-hidden className={t.status === "concluida" ? "text-green-600" : t.status === "em_andamento" ? "text-marca-600" : "text-slate-300"}>●</span>
                <span className={t.status === "concluida" ? "text-slate-500 line-through" : ""}>{t.descricao}</span>
                {t.status === "em_andamento" && <span className="text-xs font-medium text-marca-700">em andamento</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold">Histórico</h2>
        <ol className="relative ml-2 border-l-2 border-slate-200">
          {d.eventos.map((e, i) => {
            const url = urlDe(e.foto_path);
            return (
              <li key={i} className="mb-4 ml-4">
                <span className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-white ${e.tipo === "status" ? "bg-marca-600" : "bg-sky-500"}`} aria-hidden />
                <p className="text-xs text-slate-500">{dataHora(e.criado_em)}</p>
                {e.tipo === "status" && e.status && <p className="text-sm font-semibold">{NOMES_STATUS[e.status]}</p>}
                {e.texto && <p className="whitespace-pre-line text-sm">{e.texto}</p>}
                {url && (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={e.texto ?? "Foto do serviço"} className="max-h-60 w-auto rounded-lg border border-slate-200" />
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <div className="flex flex-wrap gap-2 text-sm">
        {d.checklist_entrada && (
          <Link href={`/c/${token}`} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-medium hover:bg-slate-50">
            Check-list de entrada
          </Link>
        )}
        {tel.length >= 10 && (
          <a href={`https://wa.me/${tel.length <= 11 ? `55${tel}` : tel}`} target="_blank" rel="noopener noreferrer"
            className="rounded-lg bg-green-600 px-4 py-2.5 font-medium text-white hover:bg-green-700">
            Falar com a oficina
          </a>
        )}
      </div>
      <p className="mt-8 text-center text-xs text-slate-400">Esta página atualiza sozinha · FOLLow</p>
    </main>
  );
}
