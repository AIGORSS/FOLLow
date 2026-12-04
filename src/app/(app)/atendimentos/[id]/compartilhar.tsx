"use client";
import { useState, useTransition } from "react";
import { Botao, BotaoLink } from "@/components/ui";
import { renovarLink } from "../actions";

export function Compartilhar({
  link, whatsapp, checklistId, expirado,
}: { link: string; whatsapp: string | null; checklistId: string; expirado: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const [renovando, iniciar] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      {expirado && (
        <p className="text-sm text-marca-700">As fotos do link público expiraram. Renove antes de enviar.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {whatsapp && (
          <BotaoLink href={whatsapp} target="_blank" rel="noopener noreferrer" className="bg-green-600 hover:bg-green-700">
            Enviar pelo WhatsApp
          </BotaoLink>
        )}
        <Botao
          type="button"
          variante="secundario"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          }}
        >
          {copiado ? "Link copiado!" : "Copiar link"}
        </Botao>
        <BotaoLink href={link} target="_blank" variante="secundario">Abrir / imprimir PDF</BotaoLink>
        <Botao
          type="button"
          variante="fantasma"
          disabled={renovando}
          onClick={() => iniciar(async () => {
            const r = await renovarLink(checklistId);
            setMsg(r.erro ?? "Link renovado por mais 30 dias.");
          })}
        >
          {renovando ? "Renovando…" : "Renovar link"}
        </Botao>
      </div>
      {msg && <p className="text-sm text-slate-600" aria-live="polite">{msg}</p>}
    </div>
  );
}
