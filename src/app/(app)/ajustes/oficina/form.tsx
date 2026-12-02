"use client";
import { useActionState } from "react";
import { salvarOficina } from "../actions";
import { Alerta, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

export function FormOficina({ inicial }: { inicial: Record<string, string> }) {
  const [estado, acao] = useActionState(salvarOficina, { valores: inicial });
  const v = estado.valores ?? inicial;
  const e = estado.campos ?? {};
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome da oficina" name="nome" required defaultValue={v.nome} erro={e.nome} className="sm:col-span-2" />
        <Campo rotulo="CNPJ" name="cnpj" inputMode="numeric" defaultValue={v.cnpj} erro={e.cnpj} />
        <Campo rotulo="Telefone / WhatsApp" name="telefone" type="tel" defaultValue={v.telefone} erro={e.telefone} />
        <Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email} erro={e.email} />
        <Campo rotulo="Endereço" name="endereco" defaultValue={v.endereco} erro={e.endereco} />
      </div>
      <div className="flex justify-end"><BotaoEnviar>Salvar</BotaoEnviar></div>
    </form>
  );
}
