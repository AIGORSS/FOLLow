"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icone } from "@/components/icone";

export const DURACAO_MAX_VIDEO = 60;
export const TAMANHO_MAX_VIDEO = 30 * 1024 * 1024;
const TIPOS = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

/** Extensão do arquivo pelo tipo do vídeo. */
export const extensaoVideo = (tipo: string) => (tipo.includes("mp4") ? "mp4" : tipo.includes("quicktime") ? "mov" : "webm");

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function duracaoDoArquivo(arquivo: Blob): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); resolve(Number.isFinite(v.duration) ? v.duration : 0); };
    v.onerror = () => resolve(0);
    v.src = URL.createObjectURL(arquivo);
  });
}

/**
 * Grava um vídeo curto da volta no carro pela câmera traseira (até 60 s).
 * Usa o gravador do navegador com qualidade reduzida (~10 MB por minuto); se o aparelho
 * não suportar, abre a câmera de vídeo do celular.
 */
export function GravadorVideo({ onVideo, desabilitado }: { onVideo: (video: Blob, tipo: string) => void; desabilitado?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [gravado, setGravado] = useState<{ blob: Blob; url: string; tipo: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [cameraPronta, setCameraPronta] = useState(false);
  const previa = useRef<HTMLVideoElement>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const gravador = useRef<MediaRecorder | null>(null);

  const suportaGravador = useSyncExternalStore(
    () => () => {},
    () => "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia,
    () => false,
  );

  function desligarCamera() {
    fluxo.current?.getTracks().forEach((t) => t.stop());
    fluxo.current = null;
    setCameraPronta(false);
  }

  useEffect(() => () => desligarCamera(), []);

  // Cronômetro e parada automática em 60 s.
  useEffect(() => {
    if (!gravando) return;
    const inicio = Date.now();
    const t = setInterval(() => {
      const s = (Date.now() - inicio) / 1000;
      setSegundos(s);
      if (s >= DURACAO_MAX_VIDEO) gravador.current?.stop();
    }, 250);
    return () => clearInterval(t);
  }, [gravando]);

  async function abrir() {
    setErro(null);
    if (gravado) URL.revokeObjectURL(gravado.url);
    setGravado(null);
    setSegundos(0);
    setAberto(true);
    try {
      fluxo.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      if (previa.current) {
        previa.current.srcObject = fluxo.current;
        await previa.current.play().catch(() => {});
      }
      setCameraPronta(true);
    } catch {
      setErro("Não foi possível abrir a câmera. Libere o acesso à câmera e ao microfone, ou use “Escolher vídeo”.");
    }
  }

  function iniciar() {
    if (!fluxo.current) return;
    const tipo = TIPOS.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const rec = new MediaRecorder(fluxo.current, { ...(tipo ? { mimeType: tipo } : {}), videoBitsPerSecond: 1_200_000, audioBitsPerSecond: 64_000 });
    const partes: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    rec.onstop = () => {
      setGravando(false);
      const tipoFinal = (rec.mimeType || tipo || "video/webm").split(";")[0];
      const blob = new Blob(partes, { type: tipoFinal });
      setGravado({ blob, url: URL.createObjectURL(blob), tipo: tipoFinal });
      desligarCamera();
    };
    gravador.current = rec;
    rec.start(1000);
    setSegundos(0);
    setGravando(true);
  }

  function fechar() {
    if (gravador.current?.state === "recording") gravador.current.stop();
    desligarCamera();
    if (gravado) URL.revokeObjectURL(gravado.url);
    setGravado(null);
    setAberto(false);
  }

  async function escolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    if (arquivo.size > TAMANHO_MAX_VIDEO) {
      return setErro("Vídeo grande demais (máx. 30 MB). Grave pelo botão “Gravar vídeo”, que usa qualidade menor, ou grave até 60 s.");
    }
    const duracao = await duracaoDoArquivo(arquivo);
    if (duracao > DURACAO_MAX_VIDEO + 5) return setErro(`O vídeo tem ${mmss(duracao)}. Grave no máximo 1 minuto.`);
    onVideo(arquivo, arquivo.type || "video/mp4");
  }

  const botaoArquivo = (
    <label className="botao-3d botao-3d-claro inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100">
      <Icone nome="pasta" className="h-5 w-5" /> Escolher vídeo
      <input type="file" accept="video/*" className="sr-only" aria-label="Escolher vídeo" disabled={desabilitado}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void escolherArquivo(f); }} />
    </label>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {suportaGravador ? (
          <button type="button" onClick={abrir} disabled={desabilitado}
            className="inline-flex min-h-11 items-center gap-1.5 botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white hover:bg-marca-700 disabled:opacity-50">
            <Icone nome="video" className="h-5 w-5" /> Gravar vídeo
          </button>
        ) : (
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white">
            <Icone nome="video" className="h-5 w-5" /> Gravar vídeo
            <input type="file" accept="video/*" capture="environment" className="sr-only" disabled={desabilitado}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void escolherArquivo(f); }} />
          </label>
        )}
        {botaoArquivo}
      </div>
      {erro && !aberto && <p className="text-sm text-red-700">{erro}</p>}

      {aberto && (
        <div role="dialog" aria-modal="true" aria-label="Gravar vídeo" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
          <div className="flex items-center justify-between p-3 text-sm">
            <span className="font-semibold">Vídeo da volta no carro</span>
            <button type="button" onClick={fechar} className="min-h-10 rounded-lg px-3 font-semibold">Cancelar</button>
          </div>
          <div className="relative flex flex-1 items-center justify-center overflow-hidden">
            {gravado ? (
              <video src={gravado.url} controls playsInline className="max-h-full max-w-full" aria-label="Vídeo gravado" />
            ) : (
              <video ref={previa} muted playsInline className="max-h-full max-w-full" />
            )}
            {gravando && (
              <span className="absolute left-3 top-3 rounded-full bg-red-600 px-3 py-1 text-sm font-semibold" aria-live="polite">
                ● {mmss(segundos)} / {mmss(DURACAO_MAX_VIDEO)}
              </span>
            )}
          </div>
          {erro && <p className="bg-red-700 p-3 text-sm">{erro}</p>}
          <div className="flex flex-col gap-2 p-4">
            {!gravado && !gravando && (
              <>
                <p className="text-center text-xs text-slate-300">Dê a volta no carro devagar, mostrando cada lado (30 a 60 s).</p>
                <button type="button" onClick={iniciar} disabled={!!erro || !cameraPronta}
                  className="min-h-12 rounded-xl bg-red-600 text-base font-semibold disabled:opacity-50">
                  {cameraPronta || erro ? "Iniciar gravação" : "Abrindo a câmera…"}
                </button>
              </>
            )}
            {gravando && (
              <button type="button" onClick={() => gravador.current?.stop()} className="min-h-12 rounded-xl bg-white text-base font-semibold text-black">
                Parar
              </button>
            )}
            {gravado && (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={abrir} className="botao-3d botao-3d-escuro min-h-12 rounded-xl border border-white/40 text-base font-semibold">Gravar de novo</button>
                <button type="button"
                  onClick={() => { const g = gravado; setGravado(null); setAberto(false); onVideo(g.blob, g.tipo); }}
                  className="min-h-12 botao-3d botao-3d-primario rounded-xl bg-marca-600 text-base font-semibold">Usar este vídeo</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
