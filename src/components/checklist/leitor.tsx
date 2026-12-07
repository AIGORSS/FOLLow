"use client";

import { useState } from "react";
import { Icone } from "@/components/icone";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/**
 * Botão "Ler da foto": abre a câmera, lê o texto no próprio aparelho e mostra os
 * candidatos encontrados para a pessoa escolher (nunca preenche sozinho).
 */
export function BotaoLerDaFoto<T extends string | number>({
  rotulo, caracteres, extrair, formatar = (v) => String(v), onEscolher, onFoto, className,
}: {
  rotulo: string;
  caracteres?: string;
  extrair: (texto: string) => T[];
  formatar?: (v: T) => string;
  onEscolher: (v: T) => void;
  /** Recebe a foto tirada (para aproveitá-la, ex.: como foto do painel). */
  onFoto?: (foto: File) => void;
  className?: string;
}) {
  const [estado, setEstado] = useState<
    { tipo: "parado" } | { tipo: "lendo"; progresso: number } | { tipo: "achou"; valores: T[] } | { tipo: "nada" } | { tipo: "erro" }
  >({ tipo: "parado" });

  async function ler(arquivo: File | undefined) {
    if (!arquivo) return;
    onFoto?.(arquivo);
    setEstado({ tipo: "lendo", progresso: 0 });
    try {
      const { lerTextoDaFoto } = await import("@/lib/ocr");
      const texto = await lerTextoDaFoto(arquivo, {
        caracteres,
        aoProgredir: (p) => setEstado({ tipo: "lendo", progresso: p }),
        encontrou: (t) => extrair(t).length > 0,
      });
      const valores = extrair(texto);
      setEstado(valores.length ? { tipo: "achou", valores } : { tipo: "nada" });
    } catch {
      setEstado({ tipo: "erro" });
    }
  }

  return (
    <div className={cx("flex flex-col gap-2", className)}>
      <label className={cx(
        "inline-flex min-h-10 w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100",
        estado.tipo === "lendo" && "pointer-events-none opacity-60",
      )}>
        <Icone nome="busca" />
        {estado.tipo === "lendo" ? `Lendo… ${Math.round(estado.progresso * 100)}%` : rotulo}
        <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={rotulo}
          disabled={estado.tipo === "lendo"}
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void ler(f); }} />
      </label>
      {estado.tipo === "achou" && (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Valores lidos da foto">
          <span className="text-slate-600">Encontrei:</span>
          {estado.valores.map((v) => (
            <button key={String(v)} type="button"
              onClick={() => { onEscolher(v); setEstado({ tipo: "parado" }); }}
              className="min-h-9 rounded-full border border-marca-600 bg-marca-50 px-3 text-sm font-semibold text-marca-800">
              Usar {formatar(v)}
            </button>
          ))}
          <button type="button" onClick={() => setEstado({ tipo: "parado" })} className="text-xs text-slate-500 underline">
            Nenhum
          </button>
        </div>
      )}
      {estado.tipo === "nada" && (
        <p className="text-xs text-amber-700">Não consegui ler. Tente uma foto mais de perto e sem reflexo, ou digite.</p>
      )}
      {estado.tipo === "erro" && (
        <p className="text-xs text-red-700">A leitura não funcionou neste aparelho. Digite o valor.</p>
      )}
    </div>
  );
}
