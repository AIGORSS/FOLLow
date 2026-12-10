"use client";
import { useActionState } from "react";
import { anonimizarCliente } from "./actions";
import { Alerta } from "@/components/ui";
import { BotaoConfirmar } from "@/components/botao-enviar";

/** Pedido de exclusão do titular: apaga nome, contatos e observações; os registros do serviço ficam. */
export function AnonimizarCliente({ id }: { id: string }) {
  const [estado, acao] = useActionState(anonimizarCliente.bind(null, id), {});
  return (
    <form action={acao} className="flex flex-col items-start gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <BotaoConfirmar mensagem="Anonimizar este cliente? Nome, telefone, e-mail, documento, endereço e observações serão apagados e os links enviados a ele deixam de abrir. Os atendimentos continuam para os relatórios e a lei. Isso não pode ser desfeito.">
        Anonimizar cliente
      </BotaoConfirmar>
    </form>
  );
}
