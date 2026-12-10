"use client";
import { useActionState } from "react";
import { decidirAcesso } from "./actions";
import { Alerta, Botao } from "@/components/ui";

export function DecidirAcesso({ oficina, acesso }: { oficina: string; acesso: string }) {
  const [estado, acao, pendente] = useActionState(decidirAcesso, {});
  return (
    <form action={acao} className="mt-3 flex flex-col gap-2">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <input type="hidden" name="oficina" value={oficina} />
      {acesso !== "liberada" && (
        <label className="text-sm">
          <span className="sr-only">Motivo (só se recusar)</span>
          <input
            name="motivo"
            maxLength={500}
            placeholder="Motivo, se for recusar (vai no e-mail)"
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {acesso !== "liberada" && (
          <Botao type="submit" name="decisao" value="liberar" disabled={pendente}>Liberar uso</Botao>
        )}
        {acesso !== "recusada" && (
          <Botao
            type="submit"
            name="decisao"
            value="recusar"
            variante={acesso === "liberada" ? "perigo" : "secundario"}
            disabled={pendente}
            onClick={(e) => {
              if (acesso === "liberada" && !confirm("Bloquear esta oficina? A equipe deixa de acessar os dados na hora.")) e.preventDefault();
            }}
          >
            {acesso === "liberada" ? "Bloquear acesso" : "Recusar"}
          </Botao>
        )}
      </div>
    </form>
  );
}
