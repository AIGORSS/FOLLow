"use client";
import { useActionState } from "react";
import { aceitarConvite, criarOficina } from "./actions";
import { Alerta, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

export function FormCriarOficina({ nome, oficina }: { nome: string; oficina: string }) {
  const [estado, acao] = useActionState(criarOficina, {});
  const v = estado.valores ?? { nome, oficina };
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <Campo rotulo="Nome da oficina" name="oficina" required defaultValue={v.oficina} erro={estado.campos?.oficina} />
      <Campo rotulo="Seu nome" name="nome" required defaultValue={v.nome} erro={estado.campos?.nome} />
      <BotaoEnviar pendente="Criando…">Criar oficina</BotaoEnviar>
    </form>
  );
}

export function FormAceitarConvite({ nome }: { nome: string }) {
  const [estado, acao] = useActionState(aceitarConvite, {});
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <Campo rotulo="Seu nome" name="nome" defaultValue={estado.valores?.nome ?? nome} />
      <BotaoEnviar pendente="Entrando…">Aceitar convite</BotaoEnviar>
    </form>
  );
}
