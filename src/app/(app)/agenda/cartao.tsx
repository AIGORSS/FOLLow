"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { horaDe, nomeDia, diaDe, NOMES_STATUS_AGENDAMENTO, type StatusAgendamento } from "@/lib/agenda";
import { formatarPlaca, formatarTelefone, somenteDigitos } from "@/lib/validacao";
import { ContatoRapido } from "@/components/contato";
import { avisar } from "@/components/toast";
import { aceitarPedido, mudarStatusAgendamento, recusarPedido, registrarLembrete } from "./actions";
import { Icone } from "@/components/icone";
import { MaisAcoes } from "@/components/mais-acoes";

const ITEM_MENU = "flex min-h-10 w-full items-center rounded-md px-3 text-left text-sm hover:bg-slate-100";

export type CartaoAg = {
  id: string; nome: string; telefone: string | null; placa: string | null; veiculo: string | null;
  servico: string; observacoes: string | null; inicio: string; duracao: number; status: StatusAgendamento;
  atendimentoId: string | null; mecanico: string | null; confirmadoPeloCliente: boolean; lembreteEnviado: boolean;
  conflito: boolean; precisaLembrete: boolean; whatsConfirmacao: string | null; whatsLembrete: string | null;
  online: boolean; motivoRecusa: string | null; whatsRecusa: string | null; mostrarDia?: boolean;
};

const COR_STATUS: Record<StatusAgendamento, string> = {
  solicitado: "bg-amber-100 text-amber-900",
  agendado: "bg-slate-100 text-slate-700",
  confirmado: "bg-green-100 text-green-800",
  chegou: "bg-sky-100 text-sky-800",
  faltou: "bg-red-100 text-red-800",
  cancelado: "bg-slate-100 text-slate-500 line-through",
};

const fim = (inicio: string, min: number) => horaDe(new Date(Date.parse(inicio) + min * 60000).toISOString());

export function CartaoAgendamento({ ag, editor }: { ag: CartaoAg; editor: boolean }) {
  const [pendente, iniciar] = useTransition();
  const ativo = ag.status === "agendado" || ag.status === "confirmado";
  const pedido = ag.status === "solicitado";
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");

  function responderPedido(aceitar: boolean) {
    iniciar(async () => {
      const r = aceitar ? await aceitarPedido(ag.id) : await recusarPedido(ag.id, motivo);
      if (r.erro) avisar(r.erro, "erro");
      else avisar(aceitar ? "Pedido aceito. Avise o cliente pelo WhatsApp." : "Pedido recusado. Avise o cliente pelo WhatsApp.");
      setRecusando(false);
    });
  }

  function mudar(status: StatusAgendamento, texto: string) {
    iniciar(async () => {
      const r = await mudarStatusAgendamento(ag.id, status);
      if (r.erro) avisar(r.erro, "erro"); else avisar(texto);
    });
  }
  function enviouWhats() {
    iniciar(async () => { await registrarLembrete(ag.id); });
  }

  const whats = ag.precisaLembrete ? ag.whatsLembrete : ag.whatsConfirmacao;
  const digitos = somenteDigitos(ag.telefone ?? "");
  const tel = digitos.length >= 10 ? `tel:+55${digitos.slice(-11)}` : null;

  return (
    <article
      className={`painel painel-hover flex flex-col gap-3 p-4 sm:flex-row sm:items-start ${
        ag.conflito || pedido ? "border-amber-300" : ""
      } ${ativo || pedido ? "" : "opacity-75"}`}
    >
      <div className="flex shrink-0 items-baseline gap-2 rounded-xl sm:w-24 sm:flex-col sm:items-center sm:gap-0 sm:bg-marca-50 sm:px-2 sm:py-3 sm:text-center">
        {ag.mostrarDia && <p className="text-xs font-semibold uppercase text-slate-500">{nomeDia(diaDe(ag.inicio), { weekday: "short", day: "2-digit", month: "2-digit" })}</p>}
        <p className="text-2xl font-bold tabular-nums leading-none sm:text-marca-700">{horaDe(ag.inicio)}</p>
        <p className="text-xs text-slate-500">até {fim(ag.inicio, ag.duracao)}</p>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold">{ag.nome}</p>
          {ag.placa && <span className="rounded border border-slate-700 px-1.5 font-mono text-xs font-bold">{formatarPlaca(ag.placa)}</span>}
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COR_STATUS[ag.status]}`}>
            {NOMES_STATUS_AGENDAMENTO[ag.status]}{ag.status === "confirmado" && ag.confirmadoPeloCliente ? " pelo cliente" : ""}
          </span>
        </div>
        {ag.veiculo && <p className="text-sm text-slate-600">{ag.veiculo}</p>}
        <p className="mt-1 text-sm">{ag.servico}</p>
        {ag.observacoes && <p className="mt-1 whitespace-pre-line text-xs text-slate-500">{ag.observacoes}</p>}
        {ag.online && <p className="mt-1 text-xs font-medium text-amber-800">Pedido feito pelo cliente na agenda online{ag.telefone ? ` · WhatsApp ${formatarTelefone(ag.telefone)}` : ""}</p>}
        {ag.status === "cancelado" && ag.motivoRecusa && <p className="mt-1 text-xs text-slate-500">Motivo: {ag.motivoRecusa}</p>}
        <p className="mt-1 text-xs text-slate-500">
          {ag.mecanico ? `Mecânico: ${ag.mecanico}` : "Sem mecânico definido"}
          {ag.lembreteEnviado && " · WhatsApp enviado"}
        </p>
        {ag.conflito && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-amber-700"><Icone nome="alerta" className="h-3.5 w-3.5" />Horário sobreposto com outro carro do mesmo mecânico</p>}
      </div>

      {editor && (
        <div className="flex flex-wrap items-center gap-2 sm:max-w-80 sm:justify-end">
          {ag.atendimentoId ? (
            <Link href={`/atendimentos/${ag.atendimentoId}`} className="botao-3d botao-3d-claro inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100">
              Ver atendimento
            </Link>
          ) : pedido ? (
            recusando ? (
              <div className="flex w-full flex-col gap-2 rounded-lg border border-red-200 bg-red-50 p-3 sm:w-80">
                <label htmlFor={`motivo-${ag.id}`} className="text-sm font-medium">Motivo (o cliente vê no link)</label>
                <input id={`motivo-${ag.id}`} value={motivo} onChange={(ev) => setMotivo(ev.target.value)} maxLength={300}
                  placeholder="Ex.: agenda cheia neste dia" className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm" />
                <div className="flex gap-2">
                  <button type="button" disabled={pendente} onClick={() => responderPedido(false)}
                    className="min-h-11 flex-1 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800">Recusar pedido</button>
                  <button type="button" onClick={() => setRecusando(false)}
                    className="botao-3d botao-3d-claro min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold">Voltar</button>
                </div>
              </div>
            ) : (
              <>
                <button type="button" disabled={pendente} onClick={() => responderPedido(true)}
                  className="inline-flex min-h-11 items-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white hover:bg-marca-700">
                  {pendente ? "Salvando…" : "Aceitar"}
                </button>
                <button type="button" disabled={pendente} onClick={() => setRecusando(true)}
                  className="botao-3d botao-3d-claro inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100">
                  Recusar
                </button>
                <MaisAcoes rotulo={`Mais ações para o pedido de ${ag.nome}`}>
                  {tel && <a href={tel} className={ITEM_MENU}>Ligar para o cliente</a>}
                  <Link href={`/agenda/${ag.id}`} className={ITEM_MENU}>Editar / remarcar</Link>
                </MaisAcoes>
              </>
            )
          ) : ativo ? (
            <>
              <Link
                href={`/atendimentos/novo?agendamento=${ag.id}`}
                className="inline-flex min-h-11 items-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-3 text-sm font-semibold text-white hover:bg-marca-700"
              >
                Chegou → abrir atendimento
              </Link>
              {whats && (
                <a
                  href={whats}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={enviouWhats}
                  className="botao-3d botao-3d-claro inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 text-sm font-semibold text-green-800 hover:bg-green-100"
                >
                  <Icone nome="conversa" />
                  {ag.precisaLembrete ? "Lembrar" : ag.lembreteEnviado ? "Reenviar" : "Pedir confirmação"}
                </a>
              )}
              <MaisAcoes rotulo={`Mais ações para o horário de ${ag.nome}`}>
                {ag.status === "agendado" && (
                  <button type="button" disabled={pendente} onClick={() => mudar("confirmado", "Agendamento confirmado.")} className={ITEM_MENU}>
                    Marcar como confirmado
                  </button>
                )}
                {tel && <a href={tel} className={ITEM_MENU}>Ligar para o cliente</a>}
                <Link href={`/agenda/${ag.id}`} className={ITEM_MENU}>Editar / remarcar</Link>
                <button type="button" disabled={pendente} onClick={() => mudar("faltou", "Marcado como falta.")} className={ITEM_MENU}>Não veio (falta)</button>
                <button type="button" disabled={pendente} onClick={() => mudar("cancelado", "Agendamento cancelado.")} className={`${ITEM_MENU} text-red-700 hover:bg-red-50`}>Cancelar</button>
              </MaisAcoes>
            </>
          ) : (
            <button type="button" disabled={pendente} onClick={() => mudar("agendado", "Agendamento reaberto.")}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              Reabrir
            </button>
          )}
          {!ativo && !pedido && ag.whatsRecusa && (
            <a href={ag.whatsRecusa} target="_blank" rel="noopener noreferrer"
              className="botao-3d botao-3d-claro inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-green-200 bg-green-50 px-3 text-sm font-semibold text-green-800 hover:bg-green-100">
              <Icone nome="conversa" />Avisar o cliente
            </a>
          )}
          {!ativo && !pedido && !ag.whatsRecusa && <ContatoRapido telefone={ag.telefone} nome={ag.nome} />}
        </div>
      )}
    </article>
  );
}
