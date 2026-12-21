"use client";
import { useActionState } from "react";
import { entrarDemonstracao } from "./actions";
import { Alerta } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

export function FormDemo() {
  const [estado, acao] = useActionState(entrarDemonstracao, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <BotaoEnviar pendente="Abrindo a oficina de demonstração…">Abrir a demonstração</BotaoEnviar>
    </form>
  );
}
