"use client";
import { useActionState } from "react";
import { excluirCliente } from "./actions";
import { Alerta } from "@/components/ui";
import { BotaoConfirmar } from "@/components/botao-enviar";

export function ExcluirCliente({ id }: { id: string }) {
  const [estado, acao] = useActionState(excluirCliente.bind(null, id), {});
  return (
    <form action={acao} className="flex flex-col items-start gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <BotaoConfirmar mensagem="Excluir este cliente? Esta ação não pode ser desfeita.">Excluir cliente</BotaoConfirmar>
    </form>
  );
}
