"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NOMES_PRIORIDADE, PRIORIDADES, type Prioridade } from "@/lib/orcamento";
import { gruposDisponiveis, rotuloGrupo } from "@/lib/diagnostico";
import { comprimirImagem } from "@/lib/imagem";
import { createClient } from "@/lib/supabase/client";
import type { ItemDecisao, Sugestao } from "@/lib/os-dados";
import { dataHora } from "@/lib/os";
import { AreaTexto, Botao, Campo, Etiqueta, Selecao } from "@/components/ui";
import { avisar } from "@/components/toast";
import { descartarSugestao, incluirSugestao, incluirTodasSugestoes, registrarAchado } from "@/app/(app)/atendimentos/os-actions";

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

export type ServicoOpcao = { id: string; nome: string; grupo: string | null; subgrupo: string | null };

/**
 * Achado do diagnóstico ou serviço adicional: grupo/subgrupo, serviço do catálogo (ou descrição livre),
 * quantidade, prioridade, por que precisa e foto. Vai para o balcão orçar e o cliente autorizar.
 */
export function SugerirAdicional({
  atendimentoId, oficinaId, servicos, diagnostico = false, grande = false,
}: { atendimentoId: string; oficinaId: string; servicos: ServicoOpcao[]; diagnostico?: boolean; grande?: boolean }) {
  const router = useRouter();
  const vazio = { grupo: "", subgrupo: "", servicoId: "", descricao: "", quantidade: "1", tipo: "servico" as "servico" | "peca", prioridade: "recomendado" as Prioridade, justificativa: "" };
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState(vazio);
  const [foto, setFoto] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const grupos = gruposDisponiveis(servicos);
  const subgrupos = grupos.find((g) => g.nome === f.grupo)?.subgrupos ?? [];
  const opcoes = servicos.filter((s) => (!f.grupo || s.grupo === f.grupo) && (!f.subgrupo || s.subgrupo === f.subgrupo));
  const rotulo = diagnostico ? "+ Achado do diagnóstico" : "+ Serviço adicional";
  const muda = (campo: Partial<typeof f>) => setF((x) => ({ ...x, ...campo }));

  if (!aberto) {
    return (
      <Botao variante="secundario" className={grande ? "min-h-14 w-full text-base" : undefined} onClick={() => setAberto(true)}>
        {rotulo}
      </Botao>
    );
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      let fotoPath: string | null = null;
      try {
        if (foto) {
          const blob = await comprimirImagem(foto);
          fotoPath = `${oficinaId}/servico/${atendimentoId}/${crypto.randomUUID()}.jpg`;
          const { error } = await createClient().storage.from("checklists").upload(fotoPath, blob, { contentType: "image/jpeg" });
          if (error) throw new Error(error.message);
        }
      } catch (err) {
        return setErro(`Não foi possível enviar a foto: ${(err as Error).message}`);
      }
      const r = await registrarAchado(atendimentoId, {
        descricao: f.descricao, tipo: f.tipo, prioridade: f.prioridade, justificativa: f.justificativa,
        grupo: f.grupo, subgrupo: f.subgrupo, servicoId: f.servicoId,
        quantidade: Number(f.quantidade.replace(",", ".")) || 0, fotoPath,
      });
      if (r.erro) return setErro(r.erro);
      avisar(r.sucesso ?? "Enviado.");
      setF(vazio); setFoto(null); setAberto(false);
      router.refresh();
    });
  }

  const justificativaObrigatoria = f.prioridade !== "pode_esperar";
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-sm text-slate-600">
        O balcão orça e pede a autorização do cliente. Só execute depois de aprovado.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Selecao rotulo="Grupo" value={f.grupo} onChange={(e) => muda({ grupo: e.target.value, subgrupo: "", servicoId: "" })}>
          <option value="">—</option>
          {grupos.map((g) => <option key={g.nome} value={g.nome}>{g.nome}</option>)}
        </Selecao>
        <Selecao rotulo="Subgrupo" value={f.subgrupo} disabled={!f.grupo} onChange={(e) => muda({ subgrupo: e.target.value, servicoId: "" })}>
          <option value="">—</option>
          {subgrupos.map((s) => <option key={s} value={s}>{s}</option>)}
        </Selecao>
      </div>
      {opcoes.length > 0 && (
        <Selecao rotulo="Serviço do catálogo (opcional)" value={f.servicoId} onChange={(e) => {
          const s = servicos.find((x) => x.id === e.target.value);
          muda({ servicoId: e.target.value, ...(s ? { grupo: s.grupo ?? f.grupo, subgrupo: s.subgrupo ?? f.subgrupo } : {}) });
        }}>
          <option value="">— descrever abaixo —</option>
          {opcoes.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </Selecao>
      )}
      <Campo rotulo={f.servicoId ? "Detalhe (opcional, substitui o nome)" : "O que precisa ser feito"} maxLength={300}
        required={!f.servicoId} value={f.descricao} onChange={(e) => muda({ descricao: e.target.value })}
        placeholder="Ex.: Trocar bieleta dianteira esquerda" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Campo rotulo="Quantidade" inputMode="decimal" value={f.quantidade} onChange={(e) => muda({ quantidade: e.target.value })} />
        <Selecao rotulo="Tipo" value={f.tipo} onChange={(e) => muda({ tipo: e.target.value as "servico" | "peca" })}>
          <option value="servico">Serviço</option>
          <option value="peca">Peça</option>
        </Selecao>
        <Selecao rotulo="Prioridade" value={f.prioridade} className="col-span-2 sm:col-span-1" onChange={(e) => muda({ prioridade: e.target.value as Prioridade })}>
          {PRIORIDADES.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
        </Selecao>
      </div>
      <AreaTexto rotulo={justificativaObrigatoria ? "Por que precisa? (o cliente vê)" : "Por que precisa? (opcional)"} maxLength={500} rows={2}
        required={justificativaObrigatoria} value={f.justificativa} onChange={(e) => muda({ justificativa: e.target.value })}
        placeholder="Ex.: folga excessiva, barulho ao passar em lombadas" />
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-slate-700">Foto (opcional)</span>
        <input type="file" accept="image/*" capture="environment" onChange={(e) => setFoto(e.target.files?.[0] ?? null)}
          className="text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:font-medium" />
      </label>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" disabled={pendente}>{pendente ? "Enviando…" : "Enviar para orçamento"}</Botao>
        <Botao type="button" variante="secundario" disabled={pendente} onClick={() => setAberto(false)}>Cancelar</Botao>
      </div>
      {erro && <p className="text-sm text-red-700" aria-live="polite">{erro}</p>}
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800">
          {pendentes.every((s) => s.origem === "diagnostico") ? "Achados do diagnóstico" : "Achados e serviços adicionais"} aguardando orçamento ({pendentes.length})
        </p>
        {editor && pendentes.length > 1 && (
          <Botao disabled={pendente} onClick={() => { setErro(null); iniciar(async () => { const r = await incluirTodasSugestoes(atendimentoId); if (r?.erro) setErro(r.erro); }); }}>
            Enviar todos para o orçamento
          </Botao>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {pendentes.map((s) => (
          <li key={s.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            {s.grupo && <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">{rotuloGrupo(s.grupo, s.subgrupo)}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-900">{s.quantidade !== 1 ? `${s.quantidade}× ` : ""}{s.descricao}</span>
              <Etiqueta cor={COR_PRIORIDADE[s.prioridade]}>{NOMES_PRIORIDADE[s.prioridade]}</Etiqueta>
              {s.tipo === "peca" && <Etiqueta>Peça</Etiqueta>}
            </div>
            {s.justificativa && <p className="mt-1 text-slate-700">{s.justificativa}</p>}
            {s.fotoUrl && (
              <a href={s.fotoUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.fotoUrl} alt={`Foto: ${s.descricao}`} loading="lazy" className="h-20 w-28 rounded-lg border border-amber-200 object-cover" />
              </a>
            )}
            <p className="mt-1 text-xs text-slate-500">
              {nome(s.criado_por)} · {dataHora(s.created_at)}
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
