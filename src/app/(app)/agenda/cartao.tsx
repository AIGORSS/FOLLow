"use client";
import Link from "next/link";
import { useTransition } from "react";
import { horaDe, NOMES_STATUS_AGENDAMENTO, type StatusAgendamento } from "@/lib/agenda";
import { formatarPlaca } from "@/lib/validacao";
import { ContatoRapido } from "@/components/contato";
import { avisar } from "@/components/toast";
import { mudarStatusAgendamento, registrarLembrete } from "./actions";
import { Icone } from "@/components/icone";
import { manterNaTela } from "@/components/mais-acoes";

export type CartaoAg = {
  id: string; nome: string; telefone: string | null; placa: string | null; veiculo: string | null;
  servico: string; observacoes: string | null; inicio: string; duracao: number; status: StatusAgendamento;
  atendimentoId: string | null; mecanico: string | null; confirmadoPeloCliente: boolean; lembreteEnviado: boolean;
  conflito: boolean; precisaLembrete: boolean; whatsConfirmacao: string | null; whatsLembrete: string | null;
};

const COR_STATUS: Record<StatusAgendamento, string> = {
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

  return (
    <article
      className={`flex flex-col gap-3 rounded-xl border bg-white p-4 shadow-sm sm:flex-row sm:items-start ${
        ag.conflito ? "border-amber-400" : "border-slate-200"
      } ${ativo ? "" : "opacity-75"}`}
    >
      <div className="flex shrink-0 items-baseline gap-2 sm:w-24 sm:flex-col sm:gap-0">
        <p className="text-2xl font-bold tabular-nums leading-none">{horaDe(ag.inicio)}</p>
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
        <p className="mt-1 text-xs text-slate-500">
          {ag.mecanico ? `Mecânico: ${ag.mecanico}` : "Sem mecânico definido"}
          {ag.lembreteEnviado && " · WhatsApp enviado"}
        </p>
        {ag.conflito && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-amber-700"><Icone nome="alerta" className="h-3.5 w-3.5" />Horário sobreposto com outro carro do mesmo mecânico</p>}
      </div>

      {editor && (
        <div className="flex flex-wrap items-center gap-2 sm:max-w-72 sm:justify-end">
          {ag.atendimentoId ? (
            <Link href={`/atendimentos/${ag.atendimentoId}`} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100">
              Ver atendimento
            </Link>
          ) : ativo ? (
            <>
              <Link
                href={`/atendimentos/novo?agendamento=${ag.id}`}
                className="inline-flex min-h-11 items-center rounded-lg bg-marca-600 px-3 text-sm font-semibold text-white hover:bg-marca-700"
              >
                Chegou → abrir atendimento
              </Link>
              {whats && (
                <a
                  href={whats}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={enviouWhats}
                  className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold ${
                    ag.precisaLembrete ? "border-green-600 bg-green-600 text-white hover:bg-green-700" : "border-green-300 bg-green-50 text-green-800 hover:bg-green-100"
                  }`}
                >
                  {ag.precisaLembrete ? "Lembrar no WhatsApp" : ag.lembreteEnviado ? "Reenviar WhatsApp" : "Pedir confirmação"}
                </a>
              )}
              {ag.status === "agendado" && (
                <button type="button" disabled={pendente} onClick={() => mudar("confirmado", "Agendamento confirmado.")}
                  className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100">
                  Confirmado
                </button>
              )}
              <details className="relative" onToggle={manterNaTela}>
                <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">Mais ▾</summary>
                <div className="absolute right-0 z-10 mt-1 flex w-44 flex-col rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                  <Link href={`/agenda/${ag.id}`} className="rounded px-3 py-2 text-sm hover:bg-slate-100">Editar / remarcar</Link>
                  <button type="button" disabled={pendente} onClick={() => mudar("faltou", "Marcado como falta.")} className="rounded px-3 py-2 text-left text-sm hover:bg-slate-100">Não veio (falta)</button>
                  <button type="button" disabled={pendente} onClick={() => mudar("cancelado", "Agendamento cancelado.")} className="rounded px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50">Cancelar</button>
                </div>
              </details>
            </>
          ) : (
            <button type="button" disabled={pendente} onClick={() => mudar("agendado", "Agendamento reaberto.")}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              Reabrir
            </button>
          )}
          <ContatoRapido telefone={ag.telefone} nome={ag.nome} />
        </div>
      )}
    </article>
  );
}
