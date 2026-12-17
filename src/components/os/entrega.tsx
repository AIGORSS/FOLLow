"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { moeda } from "@/lib/orcamento";
import { NOMES_FORMA, dataHora, isoParaLocal, type FormaPagamento, type Pagamento } from "@/lib/os";
import type { EstadoForm } from "@/lib/tipos";
import { Alerta, AreaTexto, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import type { Pessoa } from "./tarefas";
import { useFormLimpo } from "./form-limpo";
import {
  excluirPagamento, registrarEntrega, registrarExcecao, registrarPagamento, salvarDadosOS, type TipoExcecao,
} from "@/app/(app)/atendimentos/os-actions";

export function DadosOS({
  atendimentoId, mecanicoId, box, previsao, pessoas,
}: { atendimentoId: string; mecanicoId: string | null; box: string | null; previsao: string | null; pessoas: Pessoa[] }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(salvarDadosOS.bind(null, atendimentoId), {});
  return (
    <form action={acao} className="grid gap-3 sm:grid-cols-[1fr_8rem_1fr_auto] sm:items-end">
      <Selecao rotulo="Mecânico responsável" name="mecanico_id" defaultValue={mecanicoId ?? ""}>
        <option value="">—</option>
        {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </Selecao>
      <Campo rotulo="Box / elevador" name="box" maxLength={40} defaultValue={box ?? ""} placeholder="Ex.: 2" />
      <Campo rotulo="Previsão de entrega" name="previsao_entrega" type="datetime-local" defaultValue={isoParaLocal(previsao)} />
      <BotaoEnviar variante="secundario">Salvar</BotaoEnviar>
      {(estado.erro || estado.sucesso) && (
        <p className={`text-sm sm:col-span-4 ${estado.erro ? "text-red-700" : "text-green-700"}`} aria-live="polite">{estado.erro ?? estado.sucesso}</p>
      )}
    </form>
  );
}

export function Pagamentos({
  atendimentoId, pagamentos, totalAprovado, podeExcluir,
}: { atendimentoId: string; pagamentos: Pagamento[]; totalAprovado: number; podeExcluir: boolean }) {
  const router = useRouter();
  const [estado, acao] = useFormLimpo(registrarPagamento.bind(null, atendimentoId));
  const [forma, setForma] = useState<FormaPagamento | "">("");
  const [envios, setEnvios] = useState(0);
  if (estado.envios !== envios) { setEnvios(estado.envios); setForma(""); }
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const pago = pagamentos.reduce((s, p) => s + Number(p.valor), 0);
  const saldo = Math.round((totalAprovado - pago) * 100) / 100;

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3 min-[420px]:text-center">
        <div className="flex items-baseline justify-between gap-2 rounded-lg bg-slate-50 p-2 min-[420px]:block"><dt className="text-xs text-slate-500">Aprovado</dt><dd className="font-semibold tabular-nums">{moeda(totalAprovado)}</dd></div>
        <div className="flex items-baseline justify-between gap-2 rounded-lg bg-slate-50 p-2 min-[420px]:block"><dt className="text-xs text-slate-500">Recebido</dt><dd className="font-semibold tabular-nums text-green-700">{moeda(pago)}</dd></div>
        <div className="flex items-baseline justify-between gap-2 rounded-lg bg-slate-50 p-2 min-[420px]:block"><dt className="text-xs text-slate-500">{saldo < 0 ? "Troco / crédito" : "Falta receber"}</dt><dd className={`font-semibold tabular-nums ${saldo > 0 ? "text-marca-700" : ""}`}>{moeda(Math.abs(saldo))}</dd></div>
      </dl>

      {pagamentos.length > 0 && (
        <ul className="divide-y divide-slate-100 text-sm">
          {pagamentos.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                <span className="font-medium">{NOMES_FORMA[p.forma]}</span>
                {p.parcelas > 1 && ` em ${p.parcelas}x`}
                <span className="text-slate-500"> · {dataHora(p.recebido_em)}{p.observacao ? ` · ${p.observacao}` : ""}</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="font-semibold tabular-nums">{moeda(Number(p.valor))}</span>
                <a href={`/recibo/${atendimentoId}?pagamento=${p.id}`} target="_blank" rel="noreferrer" className="text-xs font-medium text-marca-700 underline">Recibo</a>
                {podeExcluir && (
                  <button
                    type="button"
                    disabled={pendente}
                    className="text-xs font-medium text-red-700 underline"
                    onClick={() => {
                      if (!confirm("Excluir este pagamento? A exclusão fica registrada.")) return;
                      iniciar(async () => {
                        const r = await excluirPagamento(p.id);
                        setErro(r.erro ?? null);
                        router.refresh();
                      });
                    }}
                  >
                    Excluir
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {pagamentos.length > 1 && (
        <a href={`/recibo/${atendimentoId}`} target="_blank" rel="noreferrer" className="self-start text-sm font-medium text-marca-700 underline">Recibo com todos os pagamentos</a>
      )}
      {erro && <Alerta>{erro}</Alerta>}

      <form key={estado.envios} action={acao} className="grid gap-3 sm:grid-cols-[1fr_9rem_6rem_auto] sm:items-end">
        <Selecao rotulo="Forma de pagamento" name="forma" value={forma} onChange={(e) => setForma(e.target.value as FormaPagamento)} required>
          <option value="">Escolha…</option>
          {(Object.keys(NOMES_FORMA) as FormaPagamento[]).map((f) => <option key={f} value={f}>{NOMES_FORMA[f]}</option>)}
        </Selecao>
        <Campo
          rotulo="Valor (R$)"
          name="valor"
          inputMode="decimal"
          required
          defaultValue={estado.sucesso ? (saldo > 0 ? saldo.toFixed(2).replace(".", ",") : "") : estado.valores?.valor ?? (saldo > 0 ? saldo.toFixed(2).replace(".", ",") : "")}
        />
        {forma === "credito" ? (
          <Selecao rotulo="Parcelas" name="parcelas" defaultValue="1">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}x</option>)}
          </Selecao>
        ) : <span className="hidden sm:block" />}
        <BotaoEnviar variante="secundario" pendente="Registrando…">Registrar pagamento</BotaoEnviar>
        <Campo rotulo="Observação (opcional)" name="observacao" maxLength={300} className="sm:col-span-4" />
        {estado.erro && <p className="text-sm text-red-700 sm:col-span-4">{estado.erro}</p>}
      </form>
    </div>
  );
}

export type AutorizacaoRetirada = { nome: string; documento: string; em: string } | null;

export function RegistrarEntrega({
  atendimentoId, clienteNome, saldo, tarefasAbertas, autorizacao, whatsappLink,
}: {
  atendimentoId: string; clienteNome: string; saldo: number; tarefasAbertas: number;
  /** Representante autorizado pelo cliente no link (documento já mascarado). */
  autorizacao: AutorizacaoRetirada;
  /** WhatsApp com o link de acompanhamento, onde o cliente autoriza outra pessoa. */
  whatsappLink: string | null;
}) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(registrarEntrega.bind(null, atendimentoId), {});
  const [tipo, setTipo] = useState<"cliente" | "representante">(estado.valores?.retirada_tipo === "representante" ? "representante" : "cliente");
  return (
    <form
      action={acao}
      onSubmit={(e) => {
        const avisos = [
          saldo > 0 ? `ainda faltam ${moeda(saldo)} a receber` : null,
          tarefasAbertas > 0 ? `${tarefasAbertas} tarefa(s) não concluída(s)` : null,
        ].filter(Boolean);
        if (avisos.length && !confirm(`Atenção: ${avisos.join(" e ")}. A OS só fica encerrada quando o saldo for quitado ou o crédito for autorizado. Registrar a entrega mesmo assim?`)) e.preventDefault();
      }}
      className="flex flex-col gap-3"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-slate-700">Quem está retirando?</legend>
        <div className="grid gap-2 min-[420px]:grid-cols-2">
          {([["cliente", "O próprio cliente"], ["representante", "Outra pessoa (representante)"]] as const).map(([v, r]) => (
            <label key={v} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${tipo === v ? "border-marca-500 bg-marca-50 font-medium" : "border-slate-300"}`}>
              <input type="radio" name="retirada_tipo" value={v} checked={tipo === v} onChange={() => setTipo(v)} />
              {r}
            </label>
          ))}
        </div>
      </fieldset>
      {tipo === "cliente" ? (
        <Campo key="cli" rotulo="Nome de quem retirou" name="retirado_por" defaultValue={estado.valores?.retirado_por ?? clienteNome} maxLength={120} />
      ) : autorizacao ? (
        <>
          <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
            O cliente autorizou <strong>{autorizacao.nome}</strong> (documento {autorizacao.documento}) pelo link em {dataHora(autorizacao.em)}.
            Confira o documento antes de entregar.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo key="rep" rotulo="Nome de quem está retirando" name="retirado_por" required minLength={3} maxLength={120}
              defaultValue={estado.valores?.retirado_por ?? autorizacao.nome} />
            <Campo rotulo="Documento conferido (CPF, RG ou CNH)" name="documento" required maxLength={40} inputMode="text"
              defaultValue={estado.valores?.documento ?? ""} placeholder="Digite o número do documento apresentado" />
          </div>
        </>
      ) : (
        <Alerta tipo="info">
          Para outra pessoa retirar, o cliente precisa autorizar pelo link de acompanhamento, informando o nome e o documento.
          {whatsappLink && (
            <>{" "}<a href={whatsappLink} target="_blank" rel="noreferrer" className="font-medium underline">Enviar o link pelo WhatsApp</a></>
          )}
        </Alerta>
      )}
      <div>
        <BotaoEnviar pendente="Registrando…" disabled={tipo === "representante" && !autorizacao}>Registrar entrega</BotaoEnviar>
      </div>
      {estado.erro && <p className="text-sm text-red-700" aria-live="polite">{estado.erro}</p>}
    </form>
  );
}

/** Administrador libera uma exceção à regra, com motivo registrado na linha do tempo. */
export function AutorizarExcecao({
  atendimentoId, tipo, rotulo, explicacao,
}: { atendimentoId: string; tipo: TipoExcecao; rotulo: string; explicacao: string }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(registrarExcecao.bind(null, atendimentoId, tipo), {});
  return (
    <details className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium text-amber-900">{rotulo}</summary>
      <form action={acao} className="mt-2 flex flex-col gap-2">
        <p className="text-amber-900">{explicacao}</p>
        <AreaTexto rotulo="Motivo (obrigatório)" name="justificativa" required minLength={10} maxLength={500} defaultValue={estado.valores?.justificativa ?? ""} />
        <div><BotaoEnviar variante="secundario" pendente="Registrando…">Autorizar</BotaoEnviar></div>
        {estado.erro && <p className="text-red-700" aria-live="polite">{estado.erro}</p>}
      </form>
    </details>
  );
}

export type Requisito = { rotulo: string; ok: boolean; detalhe?: string };

/** Lista do que falta para a OS ser encerrada. */
export function RequisitosEncerramento({ requisitos, encerradoEm }: { requisitos: Requisito[]; encerradoEm: string | null }) {
  return (
    <div className="flex flex-col gap-2">
      {encerradoEm && <p className="text-sm font-medium text-green-700">OS encerrada em {dataHora(encerradoEm)}.</p>}
      <ul className="flex flex-col gap-1 text-sm">
        {requisitos.map((r) => (
          <li key={r.rotulo} className="flex items-start gap-2">
            <span aria-hidden className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${r.ok ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-500"}`}>{r.ok ? "✓" : "·"}</span>
            <span>
              <span className={r.ok ? "" : "text-slate-600"}>{r.rotulo}</span>
              <span className="sr-only">{r.ok ? " (feito)" : " (pendente)"}</span>
              {r.detalhe && <span className="text-slate-500"> · {r.detalhe}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
