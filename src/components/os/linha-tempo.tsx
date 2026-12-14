"use client";
import { Icone } from "@/components/icone";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { comprimirImagem } from "@/lib/imagem";
import { dataHora, type Evento } from "@/lib/os";
import { NOMES_STATUS } from "@/lib/tipos";
import { createClient } from "@/lib/supabase/client";
import { Alerta } from "@/components/ui";
import { useFormLimpo } from "./form-limpo";
import { BotaoEnviar } from "@/components/botao-enviar";
import {
  adicionarComentario, alternarVisibilidade, excluirEvento, registrarFotoServico,
} from "@/app/(app)/atendimentos/os-actions";

export type EventoVisivel = Evento & { url: string | null; autor: string | null };

/** Formulário de comentário + envio de fotos do serviço. */
export function NovoRegistro({ atendimentoId, oficinaId }: { atendimentoId: string; oficinaId: string }) {
  const router = useRouter();
  const [estado, acao] = useFormLimpo(adicionarComentario.bind(null, atendimentoId));
  const [enviando, setEnviando] = useState(0);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const publicoFoto = useRef<HTMLInputElement>(null);
  const legenda = useRef<HTMLTextAreaElement>(null);

  async function enviarFotos(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setErroFoto(null);
    const supabase = createClient();
    const texto = legenda.current?.value ?? "";
    for (const arquivo of Array.from(arquivos)) {
      setEnviando((n) => n + 1);
      try {
        const blob = await comprimirImagem(arquivo);
        const path = `${oficinaId}/servico/${atendimentoId}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from("checklists").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw new Error(error.message);
        const r = await registrarFotoServico(atendimentoId, path, texto, publicoFoto.current?.checked ?? false);
        if (r.erro) throw new Error(r.erro);
      } catch (e) {
        setErroFoto(`Não foi possível enviar a foto: ${(e as Error).message}`);
      } finally {
        setEnviando((n) => n - 1);
      }
    }
    if (legenda.current) legenda.current.value = "";
    // Volta ao padrão (interno) para o próximo registro não ir ao cliente sem querer.
    if (publicoFoto.current) publicoFoto.current.checked = false;
    router.refresh();
  }

  return (
    <form key={estado.envios} action={acao} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <label htmlFor="texto-registro" className="text-sm font-medium text-slate-700">Comentário ou legenda da foto</label>
      <textarea
        id="texto-registro"
        ref={legenda}
        name="texto"
        rows={2}
        maxLength={2000}
        defaultValue={estado.sucesso ? "" : estado.valores?.texto}
        placeholder="Ex.: Disco de freio também está no limite."
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-marca-500 sm:text-sm"
      />
      <label className="flex items-center gap-2 text-sm">
        <input ref={publicoFoto} type="checkbox" name="publico" className="h-5 w-5 accent-marca-600" />
        Mostrar para o cliente na página de acompanhamento
      </label>
      <div className="flex flex-wrap gap-2">
        <BotaoEnviar variante="secundario" pendente="Registrando…">Registrar comentário</BotaoEnviar>
        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-700 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-marca-600">
          {enviando > 0 ? `Enviando ${enviando}…` : <><Icone nome="camera" className="h-5 w-5" />Adicionar fotos</>}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            disabled={enviando > 0}
            onChange={(e) => { void enviarFotos(e.target.files); e.target.value = ""; }}
          />
        </label>
      </div>
      {estado.erro && <p className="text-sm text-red-700">{estado.erro}</p>}
      {erroFoto && <Alerta>{erroFoto}</Alerta>}
    </form>
  );
}

export function LinhaTempo({
  eventos, usuarioId, editor,
}: { eventos: EventoVisivel[]; usuarioId: string; editor: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function executar(fn: () => Promise<{ erro?: string }>) {
    setErro(null);
    iniciar(async () => {
      const r = await fn();
      if (r.erro) setErro(r.erro);
      router.refresh();
    });
  }

  if (eventos.length === 0) return <p className="text-sm text-slate-500">Nada registrado ainda.</p>;

  return (
    <div className="flex flex-col gap-2">
      {erro && <Alerta>{erro}</Alerta>}
      <ol className="relative ml-2 border-l-2 border-slate-200">
        {eventos.map((e) => {
          const podeMexer = e.tipo !== "status" && (editor || e.autor_id === usuarioId);
          return (
            <li key={e.id} className="mb-4 ml-4">
              <span
                className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-white ${
                  e.tipo === "status" ? "bg-marca-600" : e.tipo === "foto" ? "bg-sky-500" : "bg-slate-400"
                }`}
                aria-hidden
              />
              <p className="text-xs text-slate-500">
                {dataHora(e.created_at)}{e.autor ? ` · ${e.autor}` : ""}
                {e.tipo !== "status" && (e.publico ? " · visível ao cliente" : " · interno")}
              </p>
              {e.tipo === "status" && e.status && (
                <p className="text-sm font-semibold">{NOMES_STATUS[e.status]}</p>
              )}
              {e.texto && <p className="whitespace-pre-line text-sm text-slate-800">{e.texto}</p>}
              {e.tipo === "foto" && e.url && (
                <a href={e.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.url} alt={e.texto ?? "Foto do serviço"} className="h-32 w-auto rounded-lg border border-slate-200 object-cover" />
                </a>
              )}
              {podeMexer && (
                <div className="mt-1 flex gap-3 text-xs">
                  <button
                    type="button"
                    disabled={pendente}
                    className="font-medium text-slate-600 underline hover:text-slate-900"
                    onClick={() => executar(() => alternarVisibilidade(e.id, !e.publico))}
                  >
                    {e.publico ? "Ocultar do cliente" : "Mostrar ao cliente"}
                  </button>
                  <button
                    type="button"
                    disabled={pendente}
                    className="font-medium text-red-700 underline"
                    onClick={() => { if (confirm("Excluir este registro?")) executar(() => excluirEvento(e.id)); }}
                  >
                    Excluir
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
