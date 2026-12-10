"use client";
import { useState } from "react";
import { Botao } from "@/components/ui";

/** Botão "Copiar link" (usa o compartilhamento do celular quando existe). */
export function CopiarLink({ link, rotulo = "Copiar link", titulo }: { link: string; rotulo?: string; titulo?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Botao
      type="button"
      variante="secundario"
      onClick={async () => {
        try {
          if (titulo && typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
            await navigator.share({ title: titulo, url: link });
            return;
          }
          await navigator.clipboard.writeText(link);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        } catch {
          // Compartilhamento cancelado ou área de transferência bloqueada: nada a fazer.
        }
      }}
    >
      {copiado ? "Link copiado!" : rotulo}
    </Botao>
  );
}
