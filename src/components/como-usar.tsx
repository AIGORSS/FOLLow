"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { Papel } from "@/lib/tipos";
import { VIDEOS, VIDEOS_DO_PAPEL, capituloEm, tempo, trechoDaTela, type IdVideo } from "@/lib/ajuda";

/** Botão "Como usar": abre o vídeo de instrução do perfil já no trecho da tela atual. */
export function ComoUsar({ papel, className, children }: { papel: Papel; className?: string; children: React.ReactNode }) {
  const rota = usePathname();
  const dialogo = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [aberto, setAberto] = useState(false);
  const [videoId, setVideoId] = useState<IdVideo>("dono");
  const [atual, setAtual] = useState(0);
  const inicioPendente = useRef<number | null>(null);

  const video = VIDEOS[videoId];
  const outros = VIDEOS_DO_PAPEL[papel];

  function abrir() {
    const t = trechoDaTela(rota, papel);
    setVideoId(t.video);
    setAtual(t.capitulo);
    inicioPendente.current = VIDEOS[t.video].capitulos[t.capitulo].inicio;
    setAberto(true);
  }

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  function posicionar() {
    const v = player.current;
    if (!v || inicioPendente.current == null) return;
    v.currentTime = inicioPendente.current;
    inicioPendente.current = null;
    v.play().catch(() => { /* o navegador pode exigir um toque: o botão de play fica visível */ });
  }

  function irPara(i: number, id: IdVideo = videoId) {
    setAtual(i);
    if (id !== videoId) {
      inicioPendente.current = VIDEOS[id].capitulos[i].inicio;
      setVideoId(id);
      return;
    }
    const v = player.current;
    if (!v) return;
    v.currentTime = video.capitulos[i].inicio;
    v.play().catch(() => {});
  }

  function fechar() {
    player.current?.pause();
    setAberto(false);
  }

  return (
    <>
      <button type="button" onClick={abrir} className={className} aria-haspopup="dialog">{children}</button>
      <dialog
        ref={dialogo}
        onClose={fechar}
        onClick={(e) => { if (e.target === dialogo.current) fechar(); }}
        aria-label={`Como usar: ${video.titulo}`}
        className="m-auto max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-4xl overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/60"
      >
        {aberto && (
          <div className="flex max-h-[calc(100dvh-1rem)] flex-col md:flex-row">
            <div className={`flex shrink-0 items-center justify-center bg-black ${video.vertical ? "md:w-[46%]" : "md:w-[64%]"}`}>
              <video
                key={video.id}
                ref={player}
                src={`/ajuda/${video.id}.mp4`}
                poster={`/ajuda/${video.id}.jpg`}
                controls
                muted
                playsInline
                preload="metadata"
                onLoadedMetadata={posicionar}
                onTimeUpdate={(e) => setAtual(capituloEm(video, e.currentTarget.currentTime))}
                className={`w-full ${video.vertical ? "max-h-[48dvh] object-contain md:max-h-[80dvh]" : "aspect-video"}`}
              />
            </div>
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-marca-700">Como usar</p>
                  <h2 className="truncate text-base font-semibold">{video.capitulos[atual]?.titulo ?? video.titulo}</h2>
                  <p className="text-xs text-slate-500">Vídeo: {video.titulo} · sem som, cada etapa tem o nome na tela</p>
                </div>
                <button type="button" onClick={fechar} className="-mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Fechar">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
              </div>
              <ol className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Etapas do vídeo">
                {video.capitulos.map((c, i) => (
                  <li key={c.titulo}>
                    <button type="button" onClick={() => irPara(i)} aria-current={i === atual ? "true" : undefined}
                      className={`flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-1.5 text-left text-sm ${i === atual ? "bg-marca-50 font-semibold text-marca-800" : "text-slate-700 hover:bg-slate-50"}`}>
                      <span className="w-9 shrink-0 font-mono text-xs tabular-nums text-slate-500">{tempo(c.inicio)}</span>
                      <span className="min-w-0 flex-1">{c.titulo}</span>
                    </button>
                  </li>
                ))}
              </ol>
              {outros.length > 1 && (
                <div className="flex flex-wrap gap-1.5 border-t border-slate-200 px-4 py-3">
                  <span className="mr-1 self-center text-xs text-slate-500">Outros vídeos:</span>
                  {outros.filter((id) => id !== video.id).map((id) => (
                    <button key={id} type="button" onClick={() => irPara(0, id)}
                      className="inline-flex min-h-8 items-center rounded-full border border-slate-300 bg-white px-3 text-xs font-medium hover:bg-slate-50">
                      {VIDEOS[id].titulo}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
