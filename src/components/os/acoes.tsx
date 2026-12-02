"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Botao, BotaoLink } from "@/components/ui";
import { excluirChecklistSaida, iniciarChecklistSaida } from "@/app/(app)/atendimentos/os-actions";

/** Botões de WhatsApp, copiar e abrir para um link público. */
export function CompartilharLink({ link, whatsapp, rotuloAbrir = "Abrir" }: { link: string; whatsapp: string | null; rotuloAbrir?: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      {whatsapp && (
        <BotaoLink href={whatsapp} target="_blank" rel="noopener noreferrer" className="bg-green-600 hover:bg-green-700">
          Enviar pelo WhatsApp
        </BotaoLink>
      )}
      <Botao type="button" variante="secundario" onClick={async () => {
        await navigator.clipboard.writeText(link);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2000);
      }}>
        {copiado ? "Link copiado!" : "Copiar link"}
      </Botao>
      <BotaoLink href={link} target="_blank" variante="secundario">{rotuloAbrir}</BotaoLink>
    </div>
  );
}

export function BotoesChecklistSaida({ atendimentoId, existe }: { atendimentoId: string; existe: boolean }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {existe ? (
        <>
          <BotaoLink href={`/atendimentos/${atendimentoId}/checklist?tipo=saida`}>Continuar check-list de saída</BotaoLink>
          <Botao variante="fantasma" className="text-red-700" disabled={pendente} onClick={() => {
            if (!confirm("Excluir o rascunho do check-list de saída?")) return;
            iniciar(async () => {
              const r = await excluirChecklistSaida(atendimentoId);
              setErro(r.erro ?? null);
              router.refresh();
            });
          }}>
            Excluir rascunho
          </Botao>
        </>
      ) : (
        <Botao variante="secundario" disabled={pendente} onClick={() => iniciar(async () => {
          const r = await iniciarChecklistSaida(atendimentoId);
          if (r?.erro) setErro(r.erro);
        })}>
          {pendente ? "Abrindo…" : "Fazer check-list de saída"}
        </Botao>
      )}
      {erro && <p className="text-sm text-red-700">{erro}</p>}
    </div>
  );
}
