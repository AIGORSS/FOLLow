import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { AvisoPrivacidade, CabecalhoPublico, FalarComOficina, carregarIdentidade, estiloMarca } from "@/components/publico";
import { ETAPAS_CLIENTE, NOME_STATUS_CLIENTE, dataHora, etapaCliente } from "@/lib/os";
import type { StatusAtendimento } from "@/lib/tipos";
import { formatarPlaca, formatarTelefone } from "@/lib/validacao";
import { Placa } from "@/components/ui";
import { semCaixaAlta } from "@/lib/texto";
import { Recarregar } from "./recarregar";
import { Avaliacao } from "./avaliacao";
import { AutorizarRetirada, ConfirmarRecebimento } from "./retirada";
import { PagarPix } from "./pix";
import QRCode from "qrcode";
import { gerarPixCopiaECola } from "@/lib/pix";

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
  retirada: {
    autorizado_nome: string | null; autorizado_documento: string | null; autorizado_em: string | null;
    retirado_tipo: "cliente" | "representante" | null; retirado_nome: string | null; retirado_em: string | null;
    confirmado_em: string | null; confirmado_nome: string | null;
  } | null;
  pode_confirmar?: boolean;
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
  const { data: pesquisa } = a.status === "entregue"
    ? await supabase.rpc("pesquisa_publica", { p_token: token })
    : { data: null };
  const p = pesquisa as { pode_responder: boolean; respondida: boolean; nota: number | null } | null;
  const pix = await carregarPix(supabase, token);

  const caminhos = d.eventos.map((e) => e.foto_path).filter((p): p is string => Boolean(p));
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("checklists").createSignedUrls(caminhos, 3600)
    : { data: [] };
  const urlDe = (p: string | null) => (p ? assinadas?.find((s) => s.path === p)?.signedUrl ?? null : null);

  const etapa = etapaCliente(a.status);
  const servicos = d.tarefas.filter((t) => t.tipo === "servico");
  const concluidos = servicos.filter((t) => t.status === "concluida").length;
  const identidade = await carregarIdentidade(supabase, token);
  // Quando cada etapa começou (primeiro registro de status daquela etapa).
  const inicioEtapa = ETAPAS_CLIENTE.map((e, i) => {
    if (i === 0) return a.criado_em;
    const datas = d.eventos
      .filter((ev) => ev.tipo === "status" && ev.status && e.status.includes(ev.status))
      .map((ev) => ev.criado_em)
      .sort();
    return datas[0] ?? null;
  });

  return (
    <main style={estiloMarca(identidade?.cor)} className="mx-auto max-w-2xl px-4 py-6 pb-24">
      {!["entregue", "cancelado"].includes(a.status) && <Recarregar segundos={60} />}
      <CabecalhoPublico
        identidade={identidade}
        nomeReserva={d.oficina.nome}
        detalhe={[formatarTelefone(d.oficina.telefone), d.oficina.endereco].filter(Boolean).join(" · ")}
      />

      <div className="mb-4 flex items-center gap-3">
        <Placa valor={formatarPlaca(d.veiculo.placa)} />
        <div className="min-w-0">
          <p className="text-sm text-slate-700">{[d.veiculo.marca, d.veiculo.modelo, d.veiculo.cor].filter(Boolean).map((t) => semCaixaAlta(t)).join(" · ")}</p>
          <p className="text-xs text-slate-500">Atendimento nº {a.numero}</p>
        </div>
      </div>

      <section className="mb-6 painel p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Situação atual</p>
        <h1 className="mt-1 text-2xl font-bold">{NOME_STATUS_CLIENTE[a.status]}</h1>
        <p className="mt-1 text-slate-700">{MENSAGENS[a.status]}</p>
        {a.garantia_ate && (
          <p className="mt-2 text-sm">Garantia do serviço até <strong>{new Date(`${a.garantia_ate}T12:00:00`).toLocaleDateString("pt-BR")}</strong></p>
        )}
        {d.orcamento_pendente && (
          <Link href={`/o/${d.orcamento_pendente}`} className="mt-4 inline-flex min-h-11 items-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-700">
            Ver e aprovar o orçamento
          </Link>
        )}

        {pix && !d.orcamento_pendente && (
          <a href="#pagar" className="mt-4 inline-flex min-h-11 items-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-700">
            Pagar {pix.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} com Pix
          </a>
        )}

        {a.previsao_entrega && !["entregue", "cancelado"].includes(a.status) && (
          <div className="mt-4 rounded-lg bg-marca-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-marca-700">Previsão de entrega</p>
            <p className="text-xl font-bold">{dataHora(a.previsao_entrega)}</p>
          </div>
        )}

        {etapa >= 0 && (
          <ol className="mt-6 flex flex-col" aria-label="Etapas do serviço">
            {ETAPAS_CLIENTE.map((e, i) => {
              const feita = i < etapa || a.status === "entregue";
              const atual = i === etapa && a.status !== "entregue";
              return (
                <li key={e.rotulo} className="relative flex gap-3 pb-5 last:pb-0" aria-current={atual ? "step" : undefined}>
                  {i < ETAPAS_CLIENTE.length - 1 && (
                    <span aria-hidden className={`absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 ${i < etapa ? "bg-marca-600" : "bg-slate-200"}`} />
                  )}
                  <span
                    aria-hidden
                    className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      feita ? "bg-marca-600 text-white" : atual ? "bg-white text-marca-700 ring-4 ring-marca-600" : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {feita ? "✓" : i + 1}
                    {atual && <span className="absolute inset-0 rounded-full ring-4 ring-marca-600 animate-[pulsar_1.6s_ease-in-out_infinite]" />}
                  </span>
                  <div className="min-w-0 pt-1">
                    <p className={`leading-tight ${atual ? "font-bold" : feita ? "font-medium" : "text-slate-500"}`}>
                      {e.rotulo}{atual && <span className="ml-2 rounded-full bg-marca-600 px-2 py-0.5 text-xs font-semibold text-white">agora</span>}
                    </p>
                    {(feita || atual) && inicioEtapa[i] && <p className="text-xs text-slate-500">{dataHora(inicioEtapa[i]!)}</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {pix && (
        <section id="pagar" className="mb-6 scroll-mt-4 painel p-5">
          <h2 className="mb-3 text-lg font-semibold">Pagar com Pix</h2>
          <PagarPix token={token} {...pix} />
        </section>
      )}

      {(d.pode_confirmar || d.retirada?.confirmado_em) && (
        <section id="recebimento" className="mb-6 scroll-mt-4 rounded-xl border-2 border-marca-600 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold">Recebimento do veículo</h2>
          {d.retirada?.confirmado_em
            ? <p className="text-base text-green-800">Recebimento confirmado por {d.retirada.confirmado_nome} em {dataHora(d.retirada.confirmado_em)}. Obrigado!</p>
            : <ConfirmarRecebimento token={token} nomeSugerido={d.retirada?.retirado_tipo === "representante" ? "" : d.cliente.nome} />}
        </section>
      )}

      {!["entregue", "cancelado"].includes(a.status) && (
        <section className="mb-6 painel p-5">
          <h2 className="mb-2 font-semibold">Quem vai retirar o veículo</h2>
          <AutorizarRetirada
            token={token}
            autorizado={d.retirada?.autorizado_nome && d.retirada.autorizado_documento
              ? { nome: d.retirada.autorizado_nome, documento: d.retirada.autorizado_documento } : null}
          />
        </section>
      )}

      {p && (p.pode_responder || p.respondida) && (
        <section id="avaliacao" className="mb-6 scroll-mt-4 rounded-xl border-2 border-marca-600 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold">Como foi o atendimento?</h2>
          {p.respondida
            ? <p className="text-base text-slate-700">Você deu nota <strong>{p.nota}</strong>. Obrigado pela avaliação!</p>
            : <Avaliacao token={token} oficina={identidade?.nome ?? d.oficina.nome} />}
        </section>
      )}

      {servicos.length > 0 && (
        <section className="mb-6 painel p-5">
          <h2 className="mb-2 font-semibold">Serviços aprovados · {concluidos} de {servicos.length} concluídos</h2>
          <ul className="flex flex-col gap-1.5 text-sm">
            {servicos.map((t, i) => (
              <li key={i} className="flex items-center gap-2">
                <span aria-hidden className={t.status === "concluida" ? "text-green-600" : t.status === "em_andamento" ? "text-marca-600" : "text-slate-300"}>●</span>
                <span className={t.status === "concluida" ? "text-slate-500 line-through" : ""}>{semCaixaAlta(t.descricao, "frase")}</span>
                {t.status === "em_andamento" && <span className="text-xs font-medium text-marca-700">em andamento</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-6 painel p-5">
        <h2 className="mb-3 font-semibold">Histórico</h2>
        <ol className="relative ml-2 border-l-2 border-slate-200">
          {d.eventos.map((e, i) => {
            const url = urlDe(e.foto_path);
            return (
              <li key={i} className="mb-4 ml-4">
                <span className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-white ${e.tipo === "status" ? "bg-marca-600" : "bg-sky-500"}`} aria-hidden />
                <p className="text-xs text-slate-500">{dataHora(e.criado_em)}</p>
                {e.tipo === "status" && e.status && <p className="text-sm font-semibold">{NOME_STATUS_CLIENTE[e.status]}</p>}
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
          <Link href={`/c/${token}`} className="botao-3d botao-3d-claro inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 font-medium hover:bg-slate-50">
            Check-list de entrada
          </Link>
        )}
      </div>
      <p className="mt-8 text-center text-xs text-slate-400">{["entregue", "cancelado"].includes(a.status) ? "AutoSyn" : "Esta página atualiza sozinha · AutoSyn"}</p>
      <FalarComOficina
        telefone={identidade?.telefone ?? d.oficina.telefone}
        mensagem={`Olá! Sobre o meu veículo ${formatarPlaca(d.veiculo.placa)} (atendimento nº ${a.numero}): `}
      />
      <AvisoPrivacidade identidade={identidade} />
    </main>
  );
}

type PixPublico = { chave: string; nome: string; cidade: string; valor: number; numero: number; informado_em: string | null };

/** Pix com o valor em aberto (só quando a oficina cadastrou a chave e há saldo a pagar). */
async function carregarPix(supabase: Awaited<ReturnType<typeof createClient>>, token: string) {
  const { data } = await supabase.rpc("pix_publico", { p_token: token });
  if (!data) return null;
  const x = data as PixPublico;
  const valor = Number(x.valor);
  const codigo = gerarPixCopiaECola({ chave: x.chave, nome: x.nome, cidade: x.cidade, valor, identificador: `OS${x.numero}` });
  const qrSvg = await QRCode.toString(codigo, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } });
  return { codigo, qrSvg, valor, recebedor: x.nome, informadoEm: x.informado_em };
}
