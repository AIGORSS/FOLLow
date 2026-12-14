"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { comprimirImagem } from "@/lib/imagem";
import { relogio, segundosAtuais, type Apontamento, type Tarefa } from "@/lib/os";
import { createClient } from "@/lib/supabase/client";
import { Alerta, Botao } from "@/components/ui";
import { avisar } from "@/components/toast";
import { acaoTarefa, anotarRapido, registrarFotoServico, solicitarPeca } from "@/app/(app)/atendimentos/os-actions";
import { Icone } from "@/components/icone";

const grande = "min-h-14 w-full text-base";

/** Frases comuns da oficina: um toque preenche a anotação. */
export const FRASES_RAPIDAS = [
  "Encontrei outro problema, precisa de orçamento",
  "Parado aguardando peça",
  "Teste de rodagem OK",
  "Pronto para conferência",
  "Barulho continua, investigando",
];

/** Faixa fixa com o cronômetro da tarefa em andamento e botões grandes de pausar/concluir. */
export function CronometroAtivo({
  tarefa, aberto, placa,
}: { tarefa: Pick<Tarefa, "id" | "descricao" | "segundos_trabalhados">; aberto: Apontamento; placa: string }) {
  const router = useRouter();
  const [agora, setAgora] = useState(() => Date.now());
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  function executar(acao: "pausar" | "concluir") {
    setErro(null);
    iniciar(async () => {
      const r = await acaoTarefa(tarefa.id, acao);
      if (r.erro) setErro(r.erro);
      else avisar(acao === "pausar" ? "Tarefa pausada." : "Tarefa concluída.");
      router.refresh();
    });
  }

  return (
    <section aria-label="Tarefa em andamento" className="mb-5 rounded-2xl border-2 border-marca-500 bg-marca-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-marca-700">Em andamento · {placa}</p>
      <p className="mt-1 text-lg font-semibold">{tarefa.descricao}</p>
      <p className="my-2 font-mono text-4xl font-bold tabular-nums" aria-live="off">
        {relogio(segundosAtuais(tarefa, [aberto], agora))}
      </p>
      {erro && <div className="mb-2"><Alerta>{erro}</Alerta></div>}
      <div className="grid grid-cols-2 gap-3">
        <Botao variante="secundario" className={grande} disabled={pendente} onClick={() => executar("pausar")}><Icone nome="pausa" className="mr-1.5 h-5 w-5" />Pausar</Botao>
        <Botao className={`${grande} bg-green-700 hover:bg-green-800`} disabled={pendente} onClick={() => executar("concluir")}>✓ Concluir</Botao>
      </div>
    </section>
  );
}

/** Atalhos do mecânico em cada carro: foto rápida, pedido de peça e anotação rápida. */
export function AcoesMecanico({ atendimentoId, oficinaId, legenda }: { atendimentoId: string; oficinaId: string; legenda?: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [pedindo, setPedindo] = useState(false);
  const [anotando, setAnotando] = useState(false);
  const [nota, setNota] = useState("");
  const [descricao, setDescricao] = useState("");
  const [qtd, setQtd] = useState("1");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  async function enviarFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    setEnviando(true);
    try {
      const blob = await comprimirImagem(arquivo);
      const path = `${oficinaId}/servico/${atendimentoId}/${crypto.randomUUID()}.jpg`;
      const { error } = await createClient().storage.from("checklists").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw new Error(error.message);
      const r = await registrarFotoServico(atendimentoId, path, legenda ?? "", false);
      if (r.erro) throw new Error(r.erro);
      avisar("Foto registrada na linha do tempo.");
      router.refresh();
    } catch (e) {
      setErro(`Não foi possível enviar a foto: ${(e as Error).message}`);
    } finally {
      setEnviando(false);
    }
  }

  function pedir(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await solicitarPeca(atendimentoId, descricao, Number(qtd.replace(",", ".")) || 1);
      if (r.erro) { setErro(r.erro); return; }
      avisar("Pedido de peça enviado ao balcão.");
      setDescricao("");
      setQtd("1");
      setPedindo(false);
      router.refresh();
    });
  }

  function anotar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await anotarRapido(atendimentoId, nota);
      if (r.erro) { setErro(r.erro); return; }
      avisar("Anotação registrada (só a equipe vê).");
      setNota("");
      setAnotando(false);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {erro && <Alerta>{erro}</Alerta>}
      <div className="grid grid-cols-3 gap-2">
        <label className={`botao-3d botao-3d-claro inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-100 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-marca-600 ${grande} ${enviando ? "opacity-60" : ""}`}>
          {enviando ? "Enviando…" : <><Icone nome="camera" className="h-5 w-5" />Foto</>}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={enviando}
            onChange={(e) => { void enviarFoto(e.target.files?.[0]); e.target.value = ""; }}
          />
        </label>
        <Botao variante="secundario" className={`${grande} whitespace-nowrap px-2`} aria-expanded={pedindo} aria-label="Pedir peça"
          onClick={() => { setPedindo((p) => !p); setAnotando(false); }}>
          <Icone nome="peca" className="mr-1.5 h-5 w-5" />Peça
        </Botao>
        <Botao variante="secundario" className={`${grande} whitespace-nowrap px-2`} aria-expanded={anotando} aria-label="Anotar"
          onClick={() => { setAnotando((a) => !a); setPedindo(false); }}>
          <Icone nome="nota" className="mr-1.5 h-5 w-5" />Anotar
        </Botao>
      </div>
      {anotando && (
        <form onSubmit={anotar} className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Frases prontas">
            {FRASES_RAPIDAS.map((f) => (
              <button key={f} type="button" onClick={() => setNota(f)}
                className="min-h-10 rounded-full border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:bg-slate-100 aria-pressed:border-marca-600 aria-pressed:text-marca-700"
                aria-pressed={nota === f}>
                {f}
              </button>
            ))}
          </div>
          <label className="sr-only" htmlFor={`nota-${atendimentoId}`}>Anotação</label>
          <textarea
            id={`nota-${atendimentoId}`}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="Ou escreva (dá para usar o microfone do teclado)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-marca-500"
          />
          <Botao type="submit" className={grande} disabled={pendente || !nota.trim()}>
            {pendente ? "Enviando…" : "Registrar anotação"}
          </Botao>
          <p className="text-xs text-slate-500">Fica no histórico do carro e avisa o balcão. O cliente não vê.</p>
        </form>
      )}
      {pedindo && (
        <form onSubmit={pedir} className="grid grid-cols-[1fr_5rem] gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <label className="sr-only" htmlFor={`peca-${atendimentoId}`}>Peça</label>
          <input
            id={`peca-${atendimentoId}`}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            required
            maxLength={300}
            autoFocus
            placeholder="Qual peça? Ex.: pastilha dianteira"
            className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-500"
          />
          <label className="sr-only" htmlFor={`qtd-${atendimentoId}`}>Quantidade</label>
          <input
            id={`qtd-${atendimentoId}`}
            value={qtd}
            onChange={(e) => setQtd(e.target.value)}
            inputMode="decimal"
            className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-center text-base focus:outline-none focus:ring-2 focus:ring-marca-500"
          />
          <Botao type="submit" className={`col-span-2 ${grande}`} disabled={pendente || !descricao.trim()}>
            {pendente ? "Enviando…" : "Pedir ao balcão"}
          </Botao>
        </form>
      )}
    </div>
  );
}
