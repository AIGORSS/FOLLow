"use client";
import { useActionState } from "react";
import { entrar } from "../actions";
import { Alerta, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

export function FormEntrar({ proximo }: { proximo?: string }) {
  const [estado, acao] = useActionState(entrar, {});
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {proximo && <input type="hidden" name="proximo" value={proximo} />}
      <Campo rotulo="E-mail" name="email" type="email" autoComplete="email" required defaultValue={estado.valores?.email} />
      <Campo rotulo="Senha" name="senha" type="password" autoComplete="current-password" required />
      <BotaoEnviar pendente="Entrando…">Entrar</BotaoEnviar>
    </form>
  );
}
