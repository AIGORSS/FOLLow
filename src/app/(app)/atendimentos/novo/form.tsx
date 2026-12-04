"use client";
import { useActionState } from "react";
import { criarAtendimento } from "../actions";
import { AreaTexto, Alerta, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

type OpcaoVeiculo = { id: string; rotulo: string };
type OpcaoModelo = { id: string; nome: string; padrao: boolean };

export function FormNovoAtendimento({
  veiculos, modelos, veiculoId,
}: { veiculos: OpcaoVeiculo[]; modelos: OpcaoModelo[]; veiculoId?: string }) {
  const [estado, acao] = useActionState(criarAtendimento, {});
  const v = estado.valores ?? {};
  const e = estado.campos ?? {};
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <Selecao rotulo="Veículo" name="veiculo_id" required defaultValue={v.veiculo_id ?? veiculoId ?? ""} erro={e.veiculo_id}>
        <option value="" disabled>Selecione pela placa…</option>
        {veiculos.map((o) => <option key={o.id} value={o.id}>{o.rotulo}</option>)}
      </Selecao>
      <Selecao rotulo="Modelo de check-list" name="modelo_id" required
        defaultValue={v.modelo_id ?? modelos.find((m) => m.padrao)?.id ?? modelos[0]?.id} erro={e.modelo_id}>
        {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
      </Selecao>
      <AreaTexto rotulo="O que o cliente relatou" name="relato_cliente" rows={4}
        placeholder="Ex.: barulho ao frear, luz da injeção acesa…" defaultValue={v.relato_cliente} />
      <div className="flex justify-end">
        <BotaoEnviar pendente="Abrindo…">Abrir atendimento e fazer check-list</BotaoEnviar>
      </div>
    </form>
  );
}
