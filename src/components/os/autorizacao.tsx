"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NOMES_PRIORIDADE, PRIORIDADES } from "@/lib/orcamento";
import type { ItemDecisao, Sugestao } from "@/lib/os-dados";
import { dataHora } from "@/lib/os";
import type { EstadoForm } from "@/lib/tipos";
import { AreaTexto, Botao, Campo, Etiqueta, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { avisar } from "@/components/toast";
import { useFormLimpo } from "./form-limpo";
import { descartarSugestao, incluirSugestao, sugerirServicoAdicional } from "@/app/(app)/atendimentos/os-actions";

/**
 * O que NÃO pode ser executado: itens aguardando a resposta do cliente e itens recusados.
 * Fica junto da lista de tarefas para o mecânico não fazer serviço sem autorização.
 */
export function ItensNaoAutorizados({ aguardando, recusados }: { aguardando: ItemDecisao[]; recusados: ItemDecisao[] }) {
  if (!aguardando.length && !recusados.length) return null;
  return (
    <div className="flex flex-col gap-2">
      {aguardando.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="font-semibold text-amber-900">Aguardando aprovação do cliente — não executar ainda</p>
          <ul className="mt-1 list-disc pl-5 text-amber-900">
            {aguardando.map((i, n) => <li key={n}>{i.descricao}</li>)}
          </ul>
        </div>
      )}
      {recusados.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
          <p className="font-semibold text-red-800">Recusado pelo cliente — não executar</p>
          <ul className="mt-1 list-disc pl-5 text-red-800">
            {recusados.map((i, n) => <li key={n}>{i.descricao}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

/** "Encontrei outro problema": o serviço vai para o balcão orçar e o cliente autorizar. */
export function SugerirAdicional({ atendimentoId, grande = false }: { atendimentoId: string; grande?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao] = useFormLimpo(async (anterior: EstadoForm, formData: FormData) => {
    const r = await sugerirServicoAdicional(atendimentoId, anterior, formData);
    if (r.sucesso) { avisar(r.sucesso); setAberto(false); }
    return r;
  });

  if (!aberto) {
    return (
      <Botao variante="secundario" className={grande ? "min-h-14 w-full text-base" : undefined} onClick={() => setAberto(true)}>
        + Serviço adicional
      </Botao>
    );
  }
  return (
    <form key={estado.envios} action={acao} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm text-slate-600">
        O balcão orça e pede a autorização do cliente. Só execute depois de aprovado.
      </p>
      <Campo rotulo="O que precisa ser feito" name="descricao" required maxLength={300}
        defaultValue={estado.valores?.descricao} placeholder="Ex.: Trocar bieleta dianteira esquerda" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Selecao rotulo="Prioridade" name="prioridade" defaultValue={estado.valores?.prioridade ?? "recomendado"}>
          {PRIORIDADES.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
        </Selecao>
        <Selecao rotulo="Tipo" name="tipo" defaultValue={estado.valores?.tipo ?? "servico"}>
          <option value="servico">Serviço</option>
          <option value="peca">Peça</option>
        </Selecao>
      </div>
      <AreaTexto rotulo="Motivo (opcional)" name="justificativa" maxLength={500} rows={2}
        defaultValue={estado.valores?.justificativa} placeholder="Ex.: folga excessiva, barulho ao passar em lombadas" />
      <div className="flex flex-wrap gap-2">
        <BotaoEnviar pendente="Enviando…">Enviar para orçamento</BotaoEnviar>
        <Botao type="button" variante="secundario" onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
      {estado.erro && <p className="text-sm text-red-700" aria-live="polite">{estado.erro}</p>}
    </form>
  );
}

const COR_PRIORIDADE = { urgente: "vermelho", recomendado: "laranja", pode_esperar: "cinza" } as const;

/** Sugestões de serviço adicional. Quem edita leva para o orçamento ou descarta com motivo. */
export function ListaSugestoes({
  atendimentoId, sugestoes, pessoas, editor,
}: { atendimentoId: string; sugestoes: Sugestao[]; pessoas: { id: string; nome: string }[]; editor: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [descartando, setDescartando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const nome = (id: string | null) => pessoas.find((p) => p.id === id)?.nome ?? "Equipe";
  const pendentes = sugestoes.filter((s) => s.situacao === "pendente");
  if (!pendentes.length) return null;

  function incluir(id: string) {
    setErro(null);
    iniciar(async () => {
      const r = await incluirSugestao(atendimentoId, id);
      if (r?.erro) setErro(r.erro);
    });
  }
  function descartar(id: string) {
    setErro(null);
    iniciar(async () => {
      const r = await descartarSugestao(atendimentoId, id, motivo);
      if (r.erro) setErro(r.erro);
      else { avisar("Sugestão descartada."); setDescartando(null); setMotivo(""); router.refresh(); }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold text-slate-800">Serviços adicionais sugeridos ({pendentes.length})</p>
      <ul className="flex flex-col gap-2">
        {pendentes.map((s) => (
          <li key={s.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-900">{s.descricao}</span>
              <Etiqueta cor={COR_PRIORIDADE[s.prioridade]}>{NOMES_PRIORIDADE[s.prioridade]}</Etiqueta>
              {s.tipo === "peca" && <Etiqueta>Peça</Etiqueta>}
            </div>
            {s.justificativa && <p className="mt-1 text-slate-700">{s.justificativa}</p>}
            <p className="mt-1 text-xs text-slate-500">
              {nome(s.criado_por)} · {dataHora(s.created_at)} · aguardando orçamento
            </p>
            {editor && (descartando === s.id ? (
              <div className="mt-2 flex flex-col gap-2">
                <Campo rotulo="Motivo do descarte (opcional)" value={motivo} maxLength={300}
                  onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: já incluído na revisão" />
                <div className="flex flex-wrap gap-2">
                  <Botao variante="secundario" disabled={pendente} onClick={() => descartar(s.id)}>Confirmar descarte</Botao>
                  <Botao variante="secundario" disabled={pendente} onClick={() => setDescartando(null)}>Voltar</Botao>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                <Botao disabled={pendente} onClick={() => incluir(s.id)}>Incluir no orçamento</Botao>
                <Botao variante="secundario" disabled={pendente} onClick={() => { setDescartando(s.id); setMotivo(""); }}>Descartar</Botao>
              </div>
            ))}
          </li>
        ))}
      </ul>
      {erro && <p className="text-sm text-red-700" aria-live="polite">{erro}</p>}
    </div>
  );
}
