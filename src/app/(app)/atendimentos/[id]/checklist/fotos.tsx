"use client";
import { Icone } from "@/components/icone";

/** `pendente`: tirada sem internet, guardada no aparelho aguardando envio. */
export type Foto = { id: string; url: string; referencia: string | null; pendente?: boolean };

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Botão que abre a câmera (ou a galeria) e entrega os arquivos escolhidos. */
export function BotaoCamera({
  rotulo, onArquivos, galeria = false, variante = "secundario", className,
}: {
  rotulo: string;
  onArquivos: (arquivos: FileList | null) => void;
  galeria?: boolean;
  variante?: "primario" | "secundario" | "compacto";
  className?: string;
}) {
  return (
    <label
      className={cx(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg font-semibold",
        variante === "primario" && "min-h-11 bg-marca-600 px-4 text-sm text-white hover:bg-marca-700",
        variante === "secundario" && "min-h-11 border border-slate-300 bg-white px-4 text-sm text-slate-800 hover:bg-slate-100",
        variante === "compacto" && "min-h-10 border border-slate-300 bg-white px-3 text-xs text-slate-700 hover:bg-slate-100",
        className,
      )}
    >
      <Icone nome="camera" className="h-5 w-5" /> {rotulo}
      <input
        type="file"
        accept="image/*"
        {...(galeria ? { multiple: true } : { capture: "environment" as const })}
        className="sr-only"
        onChange={(e) => { onArquivos(e.target.files); e.target.value = ""; }}
      />
    </label>
  );
}

/** Miniaturas com botão de remover. */
export function Miniaturas({
  fotos, rotulo, onRemover, className,
}: {
  fotos: Foto[];
  rotulo: string;
  onRemover: (id: string) => void;
  className?: string;
}) {
  if (!fotos.length) return null;
  return (
    <div className={cx("flex flex-wrap gap-2", className)}>
      {fotos.map((f, k) => (
        <div key={f.id} className="relative h-20 w-20">
          <a href={f.url} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={`${rotulo} — foto ${k + 1}`} className="h-20 w-20 rounded-lg object-cover" />
          </a>
          {f.pendente && (
            <span className="absolute inset-x-0 bottom-0 rounded-b-lg bg-black/65 py-0.5 text-center text-[10px] font-semibold text-white">
              Aguardando envio
            </span>
          )}
          <button
            type="button"
            aria-label={`Remover foto ${k + 1} de ${rotulo}`}
            onClick={() => onRemover(f.id)}
            className="absolute -right-1.5 -top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-base leading-none text-white"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
