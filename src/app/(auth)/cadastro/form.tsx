"use client";
import { useActionState } from "react";
import { cadastrar } from "../actions";
import { Alerta, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { DICA_SENHA, SENHA_MINIMA } from "@/lib/senha";

export function FormCadastro({ indicacao }: { indicacao?: string }) {
  const [estado, acao] = useActionState(cadastrar, {});
  if (estado.sucesso) return <Alerta tipo="sucesso">{estado.sucesso}</Alerta>;
  const v = estado.valores ?? {};
  const e = estado.campos ?? {};
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {indicacao && <input type="hidden" name="indicacao" value={indicacao} />}
      <Campo rotulo="Seu nome" name="nome" autoComplete="name" required defaultValue={v.nome} erro={e.nome} />
      <Campo
        rotulo="Nome da oficina"
        name="oficina"
        defaultValue={v.oficina}
        erro={e.oficina}
        dica="Deixe em branco se você recebeu um convite para entrar em uma oficina."
      />
      <Campo rotulo="E-mail" name="email" type="email" autoComplete="email" required defaultValue={v.email} erro={e.email} />
      <Campo rotulo="Senha" name="senha" type="password" autoComplete="new-password" required minLength={SENHA_MINIMA} maxLength={72} erro={e.senha} dica={DICA_SENHA} />
      <BotaoEnviar pendente="Criando conta…">Criar conta</BotaoEnviar>
    </form>
  );
}
