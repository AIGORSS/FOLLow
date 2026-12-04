"use client";
import { useFormStatus } from "react-dom";
import { Botao } from "@/components/ui";
import type { ComponentProps } from "react";

export function BotaoEnviar({ children, pendente = "Salvando…", disabled, ...props }: ComponentProps<typeof Botao> & { pendente?: string }) {
  const { pending } = useFormStatus();
  return (
    <Botao type="submit" disabled={pending || disabled} {...props}>
      {pending ? pendente : children}
    </Botao>
  );
}

/** Botão que pede confirmação antes de enviar o formulário. */
export function BotaoConfirmar({ mensagem, children, ...props }: ComponentProps<typeof Botao> & { mensagem: string }) {
  const { pending } = useFormStatus();
  return (
    <Botao
      type="submit"
      variante="perigo"
      disabled={pending}
      onClick={(e) => { if (!confirm(mensagem)) e.preventDefault(); }}
      {...props}
    >
      {children}
    </Botao>
  );
}
