"use client";
import { useActionState } from "react";
import { excluirVeiculo, salvarVeiculo } from "./actions";
import type { EstadoForm, Veiculo } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { Alerta, AreaTexto, Campo, Selecao } from "@/components/ui";
import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-enviar";

type OpcaoCliente = { id: string; nome: string };

const inicial = (v?: Veiculo, clienteId?: string): Record<string, string> => ({
  cliente_id: v?.cliente_id ?? clienteId ?? "",
  placa: v ? formatarPlaca(v.placa) : "",
  marca: v?.marca ?? "",
  modelo: v?.modelo ?? "",
  ano: v?.ano?.toString() ?? "",
  cor: v?.cor ?? "",
  chassi: v?.chassi ?? "",
  km_atual: v?.km_atual?.toString() ?? "",
  observacoes: v?.observacoes ?? "",
});

export function FormVeiculo({
  veiculo, clientes, clienteId, somenteLeitura = false,
}: { veiculo?: Veiculo; clientes: OpcaoCliente[]; clienteId?: string; somenteLeitura?: boolean }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(
    salvarVeiculo.bind(null, veiculo?.id ?? null),
    { valores: inicial(veiculo, clienteId) },
  );
  const v = estado.valores ?? inicial(veiculo, clienteId);
  const e = estado.campos ?? {};

  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <fieldset disabled={somenteLeitura} className="grid gap-4 sm:grid-cols-2">
        <Selecao rotulo="Cliente (proprietário)" name="cliente_id" required defaultValue={v.cliente_id} erro={e.cliente_id} className="sm:col-span-2">
          <option value="" disabled>Selecione…</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Selecao>
        <Campo
          rotulo="Placa" name="placa" required autoCapitalize="characters" autoComplete="off" maxLength={8}
          placeholder="ABC1D23" defaultValue={v.placa} erro={e.placa}
          onInput={(ev) => { ev.currentTarget.value = ev.currentTarget.value.toUpperCase(); }}
        />
        <Campo rotulo="Km atual" name="km_atual" inputMode="numeric" defaultValue={v.km_atual} erro={e.km_atual} />
        <Campo rotulo="Marca" name="marca" placeholder="Fiat" defaultValue={v.marca} erro={e.marca} />
        <Campo rotulo="Modelo" name="modelo" placeholder="Uno 1.0" defaultValue={v.modelo} erro={e.modelo} />
        <Campo rotulo="Ano" name="ano" inputMode="numeric" maxLength={4} defaultValue={v.ano} erro={e.ano} />
        <Campo rotulo="Cor" name="cor" defaultValue={v.cor} erro={e.cor} />
        <Campo rotulo="Chassi" name="chassi" autoCapitalize="characters" maxLength={17} defaultValue={v.chassi} erro={e.chassi} className="sm:col-span-2" />
        <AreaTexto rotulo="Observações" name="observacoes" defaultValue={v.observacoes} className="sm:col-span-2" />
      </fieldset>
      {!somenteLeitura && (
        <div className="flex justify-end">
          <BotaoEnviar>{veiculo ? "Salvar alterações" : "Cadastrar veículo"}</BotaoEnviar>
        </div>
      )}
    </form>
  );
}

export function ExcluirVeiculo({ id }: { id: string }) {
  const [estado, acao] = useActionState(excluirVeiculo.bind(null, id), {});
  return (
    <form action={acao} className="flex flex-col items-start gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <BotaoConfirmar mensagem="Excluir este veículo? Esta ação não pode ser desfeita.">Excluir veículo</BotaoConfirmar>
    </form>
  );
}
