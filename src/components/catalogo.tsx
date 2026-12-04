"use client";
import { useActionState, type ReactNode } from "react";
import { excluirCatalogo, salvarCatalogo, type TabelaCatalogo } from "@/app/(app)/ajustes/catalogo-actions";
import type { EstadoForm } from "@/lib/tipos";
import { Alerta } from "@/components/ui";
import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-enviar";

/** Formulário genérico dos catálogos. `campos` recebe valores e erros e devolve os inputs. */
export function FormCatalogo({
  tabela, id, inicial, somenteLeitura, campos,
}: {
  tabela: TabelaCatalogo;
  id: string | null;
  inicial: Record<string, string>;
  somenteLeitura?: boolean;
  campos: (v: Record<string, string>, e: Record<string, string>) => ReactNode;
}) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(salvarCatalogo.bind(null, tabela, id), { valores: inicial });
  const v = estado.valores ?? inicial;
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <fieldset disabled={somenteLeitura} className="grid gap-4 sm:grid-cols-2">
        {campos(v, estado.campos ?? {})}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="ativo" defaultChecked={v.ativo !== ""} className="h-4 w-4 accent-marca-600" />
          Ativo (aparece ao montar orçamentos)
        </label>
      </fieldset>
      {!somenteLeitura && <div className="flex justify-end"><BotaoEnviar>Salvar</BotaoEnviar></div>}
    </form>
  );
}

export function ExcluirCatalogo({ tabela, id, rotulo }: { tabela: TabelaCatalogo; id: string; rotulo: string }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(excluirCatalogo.bind(null, tabela, id), {});
  return (
    <form action={acao} className="flex flex-col items-start gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <BotaoConfirmar mensagem={`Excluir ${rotulo}?`}>Excluir</BotaoConfirmar>
    </form>
  );
}
