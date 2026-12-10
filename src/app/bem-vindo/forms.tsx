"use client";
import { useActionState } from "react";
import { aceitarConvite, criarOficina } from "./actions";
import { Alerta, AreaTexto, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

export function FormCriarOficina({ nome, oficina }: { nome: string; oficina: string }) {
  const [estado, acao] = useActionState(criarOficina, {});
  const v = estado.valores ?? { nome, oficina };
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <Campo rotulo="Nome da oficina" name="oficina" required defaultValue={v.oficina} erro={estado.campos?.oficina} />
      <Campo rotulo="Seu nome (responsável)" name="nome" required autoComplete="name" defaultValue={v.nome} erro={estado.campos?.nome} />
      <Campo rotulo="WhatsApp com DDD" name="telefone" type="tel" inputMode="tel" required autoComplete="tel" placeholder="(11) 99999-9999" defaultValue={v.telefone} erro={estado.campos?.telefone} />
      <Campo rotulo="Cidade / UF" name="cidade" required placeholder="Ex.: Recife/PE" defaultValue={v.cidade} erro={estado.campos?.cidade} />
      <AreaTexto rotulo="Conte um pouco da oficina (opcional)" name="mensagem" maxLength={500} rows={3} placeholder="Ex.: mecânica geral, 3 mecânicos, uns 40 carros por mês" defaultValue={v.mensagem} />
      <BotaoEnviar pendente="Enviando…">Pedir acesso</BotaoEnviar>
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
