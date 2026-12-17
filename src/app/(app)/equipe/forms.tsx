"use client";
import { useActionState } from "react";
import { atualizarMembro, convidar } from "./actions";
import { NOMES_PAPEIS, type EstadoForm, type Papel } from "@/lib/tipos";
import { PERMISSOES, type ColunaPermissao } from "@/lib/permissoes";
import { Alerta, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

const OPCOES = (Object.keys(NOMES_PAPEIS) as Papel[]).map((p) => (
  <option key={p} value={p}>{NOMES_PAPEIS[p]}</option>
));

export function FormConvite() {
  const [estado, acao] = useActionState(convidar, {});
  const v = estado.valores ?? {};
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Campo rotulo="E-mail" name="email" type="email" required defaultValue={v.email} erro={estado.campos?.email} />
        <Campo rotulo="Nome" name="nome" defaultValue={v.nome} />
        <Selecao rotulo="Perfil" name="papel" defaultValue={v.papel ?? "mecanico"}>{OPCOES}</Selecao>
      </div>
      <div className="flex justify-end"><BotaoEnviar pendente="Convidando…">Convidar</BotaoEnviar></div>
    </form>
  );
}

export function FormMembro({ id, papel, ativo, comissao, permissoes }: {
  id: string; papel: Papel; ativo: boolean; comissao: number; permissoes: Record<ColunaPermissao, boolean>;
}) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(atualizarMembro.bind(null, id), {});
  return (
    <form action={acao} className="flex flex-wrap items-end gap-3">
      {papel === "atendente" && (
        <fieldset className="order-last w-full rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold">Permissões</legend>
          <input type="hidden" name="permissoes" value="1" />
          <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            {PERMISSOES.map((p) => (
              <label key={p.coluna} className="flex min-h-11 items-start gap-2 py-1 text-sm">
                <input type="checkbox" name={p.coluna} defaultChecked={permissoes[p.coluna]} className="mt-0.5 h-4 w-4 shrink-0 accent-marca-600" />
                <span><span className="font-medium">{p.rotulo}</span><span className="block text-xs text-slate-500">{p.descricao}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Selecao rotulo="Perfil" name="papel" defaultValue={papel} className="w-40">{OPCOES}</Selecao>
      <Campo rotulo="Comissão (%)" name="comissao_pct" inputMode="decimal" defaultValue={String(comissao).replace(".", ",")} className="w-28" />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="ativo" defaultChecked={ativo} className="h-4 w-4 accent-marca-600" /> Ativo
      </label>
      <BotaoEnviar variante="secundario">Salvar</BotaoEnviar>
      {estado.erro && <p className="w-full text-sm text-red-700">{estado.erro}</p>}
      {estado.sucesso && <p className="w-full text-sm text-green-700">{estado.sucesso}</p>}
    </form>
  );
}
