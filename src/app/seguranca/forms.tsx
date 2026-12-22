"use client";
import { useActionState } from "react";
import { Alerta, Botao, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { DICA_SENHA, SENHA_MINIMA } from "@/lib/senha";
import { sairDeTodos, trocarSenha } from "./actions";

export function FormTrocarSenha() {
  const [estado, acao] = useActionState(trocarSenha, {});
  const e = estado.campos ?? {};
  return (
    <form action={acao} className="flex flex-col gap-4" key={estado.sucesso}>
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <Campo rotulo="Senha atual" name="atual" type="password" autoComplete="current-password" required erro={e.atual} />
      <Campo rotulo="Nova senha" name="nova" type="password" autoComplete="new-password" required minLength={SENHA_MINIMA} maxLength={72} erro={e.nova} dica={DICA_SENHA} />
      <Campo rotulo="Repita a nova senha" name="repetir" type="password" autoComplete="new-password" required erro={e.repetir} />
      <BotaoEnviar pendente="Trocando…">Trocar senha</BotaoEnviar>
    </form>
  );
}

export function BotaoSairDeTodos() {
  return (
    <form
      action={sairDeTodos}
      onSubmit={(ev) => { if (!confirm("Sair da conta em todos os aparelhos, inclusive neste?")) ev.preventDefault(); }}
    >
      <Botao type="submit" variante="perigo">Sair de todos os aparelhos</Botao>
    </form>
  );
}
