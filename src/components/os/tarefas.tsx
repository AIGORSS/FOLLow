"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  NOMES_STATUS_TAREFA, duracao, progressoTarefas, relogio, segundosAtuais,
  type Apontamento, type StatusTarefa, type Tarefa,
} from "@/lib/os";
import { useFormLimpo } from "./form-limpo";
import { Alerta, Botao, Campo, Selecao } from "@/components/ui";
import { avisar } from "@/components/toast";
import { BotaoEnviar } from "@/components/botao-enviar";
import { acaoTarefa, adicionarTarefa, atribuirTarefa, excluirTarefa } from "@/app/(app)/atendimentos/os-actions";
import { semCaixaAlta } from "@/lib/texto";

export type Pessoa = { id: string; nome: string };

const COR: Record<StatusTarefa, string> = {
  pendente: "bg-slate-100 text-slate-700",
  em_andamento: "bg-marca-100 text-marca-700",
  pausada: "bg-amber-100 text-amber-800",
  concluida: "bg-green-100 text-green-800",
};

/** Atualiza o relógio a cada segundo enquanto houver cronômetro aberto. */
function useAgora(ativo: boolean) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (!ativo) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [ativo]);
  return agora;
}

export function ListaTarefas({
  tarefas, abertos, usuarioId, editor, encerrado, pessoas, mostrarProgresso = true, grande = false,
}: {
  tarefas: Tarefa[];
  abertos: Apontamento[];
  usuarioId: string;
  editor: boolean;
  encerrado: boolean;
  pessoas: Pessoa[];
  mostrarProgresso?: boolean;
  /** Botões grandes (uso na oficina, com luva ou mão suja). */
  grande?: boolean;
}) {
  const tam = grande ? "min-h-14 flex-1 text-base sm:flex-none" : "";
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const agora = useAgora(abertos.length > 0);
  const nome = (id: string | null) => pessoas.find((p) => p.id === id)?.nome ?? null;
  const progresso = progressoTarefas(tarefas);

  function executar(id: string, fn: () => Promise<{ erro?: string }>, ok?: string) {
    setErro(null);
    setOcupada(id);
    iniciar(async () => {
      const r = await fn();
      if (r.erro) setErro(r.erro);
      else if (ok) avisar(ok);
      router.refresh();
      setOcupada(null);
    });
  }

  const abertas = tarefas.filter((t) => t.status !== "concluida");
  const feitas = tarefas.filter((t) => t.status === "concluida");
  const linha = (t: Tarefa) => {
          const meu = abertos.some((a) => a.tarefa_id === t.id && a.mecanico_id === usuarioId);
          const rodando = abertos.some((a) => a.tarefa_id === t.id);
          const segundos = segundosAtuais(t, abertos, agora);
          const ocupado = pendente && ocupada === t.id;
          const concluida = t.status === "concluida";
          return (
            <li key={t.id} className={`flex gap-2 py-3 sm:flex-row sm:items-center sm:justify-between ${concluida ? "flex-row items-center justify-between" : "flex-col"}`}>
              <div className="min-w-0">
                <p className={`font-medium ${grande ? "text-base" : ""} ${concluida ? "text-slate-500 line-through" : ""}`}>
                  {t.tipo === "peca" && <span className="mr-1.5 rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-violet-800 no-underline">Peça</span>}
                  {semCaixaAlta(t.descricao, "frase")}
                  {t.tipo === "peca" && Number(t.quantidade) !== 1 && <span className="text-slate-500"> × {Number(t.quantidade).toLocaleString("pt-BR")}</span>}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                  <span className={`rounded-full px-2 py-0.5 font-medium ${COR[t.status]}`}>
                    {t.tipo === "peca" ? (concluida ? "Recebida" : "Aguardando") : NOMES_STATUS_TAREFA[t.status]}
                  </span>
                  {t.tipo === "servico" && (
                    <span className={`tabular-nums ${rodando ? "font-semibold text-marca-700" : ""}`}>
                      {rodando ? relogio(segundos) : duracao(segundos)}
                      {t.tempo_estimado_min ? ` / previsto ${duracao(t.tempo_estimado_min * 60)}` : ""}
                    </span>
                  )}
                  {!editor && nome(t.mecanico_id) && <span>· {nome(t.mecanico_id)}</span>}
                </p>
              </div>
              <div className={`flex flex-wrap items-center gap-2 ${grande && !concluida ? "w-full sm:w-auto" : ""}`}>
                {editor && !encerrado && t.tipo === "servico" && (
                  <select
                    aria-label={`Responsável por ${t.descricao}`}
                    className="min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    value={t.mecanico_id ?? ""}
                    disabled={ocupado}
                    onChange={(e) => executar(t.id, () => atribuirTarefa(t.id, e.target.value || null), "Responsável atualizado.")}
                  >
                    <option value="">Sem responsável</option>
                    {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                  </select>
                )}
                {!encerrado && t.tipo === "servico" && !concluida && (
                  meu ? (
                    <Botao variante="secundario" className={tam} disabled={ocupado} onClick={() => executar(t.id, () => acaoTarefa(t.id, "pausar"), "Tarefa pausada.")}>Pausar</Botao>
                  ) : (
                    <Botao className={tam} disabled={ocupado} onClick={() => executar(t.id, () => acaoTarefa(t.id, "iniciar"), "Cronômetro iniciado.")}>
                      {t.status === "pendente" ? "Iniciar" : "Continuar"}
                    </Botao>
                  )
                )}
                {!encerrado && !concluida && (
                  <Botao variante="secundario" className={tam} disabled={ocupado} onClick={() => executar(t.id, () => acaoTarefa(t.id, "concluir"), t.tipo === "peca" ? "Peça recebida." : "Tarefa concluída.")}>
                    {t.tipo === "peca" ? "Peça recebida" : "Concluir"}
                  </Botao>
                )}
                {!encerrado && concluida && (
                  <Botao variante="fantasma" disabled={ocupado} onClick={() => executar(t.id, () => acaoTarefa(t.id, "reabrir"), "Tarefa reaberta.")}>
                    {t.tipo === "peca" ? "Desfazer" : "Reabrir"}
                  </Botao>
                )}
                {editor && !encerrado && !t.orcamento_item_id && t.segundos_trabalhados === 0 && !rodando && t.status === "pendente" && (
                  <Botao
                    variante="fantasma"
                    className="text-red-700"
                    disabled={ocupado}
                    aria-label={`Excluir ${t.descricao}`}
                    onClick={() => { if (confirm("Excluir esta tarefa?")) executar(t.id, () => excluirTarefa(t.id), "Tarefa excluída."); }}
                  >
                    Excluir
                  </Botao>
                )}
              </div>
            </li>
          );
  };

  if (tarefas.length === 0) {
    return <p className="text-sm text-slate-500">Nenhuma tarefa. Elas são criadas quando o cliente aprova o orçamento.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {mostrarProgresso && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-slate-600">
            <span>{progresso.concluidas} de {progresso.total} concluídas</span>
            <span>{progresso.pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={progresso.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso das tarefas">
            <div className="h-full bg-green-500 transition-all" style={{ width: `${progresso.pct}%` }} />
          </div>
        </div>
      )}
      {erro && <Alerta>{erro}</Alerta>}
      <ul className="divide-y divide-slate-100">
        {abertas.map(linha)}
      </ul>
      {/* As concluídas ficam recolhidas: o que falta fazer aparece primeiro. */}
      {feitas.length > 0 && (
        <details className="group/feitas rounded-lg border border-slate-200 px-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-slate-600 [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-green-100 text-xs text-green-700">✓</span>
            {feitas.length} {feitas.length === 1 ? "concluída" : "concluídas"}
            <span aria-hidden className="ml-auto text-slate-400 group-open/feitas:rotate-180">▾</span>
          </summary>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {feitas.map(linha)}
          </ul>
        </details>
      )}
    </div>
  );
}

export function NovaTarefa({ atendimentoId, pessoas }: { atendimentoId: string; pessoas: Pessoa[] }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao] = useFormLimpo(adicionarTarefa.bind(null, atendimentoId));

  if (!aberto) return <Botao variante="secundario" onClick={() => setAberto(true)}>+ Tarefa interna</Botao>;
  return (
    <form key={estado.envios} action={acao} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
      <Campo rotulo="Descrição" name="descricao" required maxLength={300} defaultValue={estado.sucesso ? "" : estado.valores?.descricao} placeholder="Ex.: Lavagem do motor" />
      <Selecao rotulo="Tipo" name="tipo" defaultValue="servico">
        <option value="servico">Serviço</option>
        <option value="peca">Peça a receber</option>
      </Selecao>
      <Selecao rotulo="Responsável" name="mecanico_id" defaultValue="">
        <option value="">—</option>
        {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </Selecao>
      <BotaoEnviar>Adicionar</BotaoEnviar>
      <p className="text-xs text-slate-500 sm:col-span-4">Tarefa interna não entra na cobrança. Serviço cobrado do cliente vai pelo orçamento (use “+ Serviço adicional”).</p>
      {estado.erro && <p className="text-sm text-red-700 sm:col-span-4">{estado.erro}</p>}
    </form>
  );
}
