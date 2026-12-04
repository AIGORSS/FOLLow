"use client";
import { useActionState, useState } from "react";
import { registrarMovimento } from "../actions";
import { Alerta, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { quantidade, type TipoMovimento } from "@/lib/estoque";
import { numeroParaTexto } from "@/lib/orcamento";

const ABAS: { tipo: TipoMovimento; rotulo: string; dica: string }[] = [
  { tipo: "entrada", rotulo: "Entrada", dica: "Chegou peça do fornecedor" },
  { tipo: "saida", rotulo: "Saída", dica: "Usou ou perdeu fora de uma OS" },
  { tipo: "ajuste", rotulo: "Contagem", dica: "Corrigir com o que tem na prateleira" },
];

export function FormMovimento({ pecaId, saldo, custo, fornecedores }: {
  pecaId: string; saldo: number; custo: number; fornecedores: { id: string; nome: string }[];
}) {
  const [estado, acao] = useActionState(registrarMovimento, {});
  const [tipo, setTipo] = useState<TipoMovimento>((estado.valores?.tipo as TipoMovimento) ?? "entrada");
  const v = estado.valores ?? {};
  const e = estado.campos ?? {};
  // Depois de salvar com sucesso, o formulário volta limpo (key muda).
  const chave = estado.sucesso ?? "";

  return (
    <form action={acao} key={chave} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <input type="hidden" name="peca_id" value={pecaId} />
      <input type="hidden" name="tipo" value={tipo} />

      <div role="radiogroup" aria-label="Tipo de movimento" className="grid grid-cols-3 gap-2">
        {ABAS.map((a) => (
          <button key={a.tipo} type="button" role="radio" aria-checked={tipo === a.tipo} onClick={() => setTipo(a.tipo)}
            className={`min-h-14 rounded-lg border px-2 py-2 text-sm font-semibold ${tipo === a.tipo ? "border-marca-600 bg-marca-50 text-marca-800 ring-2 ring-marca-600" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
            {a.rotulo}
            <span className="block text-xs font-normal text-slate-500">{a.dica}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          key={tipo}
          rotulo={tipo === "ajuste" ? "Quantidade contada na prateleira" : "Quantidade"}
          name="quantidade" inputMode="decimal" required autoComplete="off"
          defaultValue={v.quantidade ?? (tipo === "ajuste" ? numeroParaTexto(saldo, 0) : "")}
          dica={tipo === "ajuste" ? `Saldo no sistema: ${quantidade(saldo)}` : undefined}
          erro={e.quantidade}
        />
        {tipo === "entrada" && (
          <>
            <Campo rotulo="Custo unitário (opcional)" name="custo_unitario" inputMode="decimal" placeholder={numeroParaTexto(custo)}
              defaultValue={v.custo_unitario} dica="Se informado, atualiza o custo da peça" erro={e.custo_unitario} />
            {fornecedores.length > 0 && (
              <Selecao rotulo="Fornecedor (opcional)" name="fornecedor_id" defaultValue={v.fornecedor_id ?? ""} erro={e.fornecedor_id}>
                <option value="">—</option>
                {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </Selecao>
            )}
          </>
        )}
        <Campo rotulo="Observação (opcional)" name="observacao" maxLength={300} defaultValue={v.observacao}
          placeholder={tipo === "saida" ? "Ex.: usado no carro da oficina" : tipo === "ajuste" ? "Ex.: contagem do mês" : "Ex.: nota 1234"}
          className={tipo === "entrada" && fornecedores.length > 0 ? "" : "sm:col-span-2"} erro={e.observacao} />
      </div>

      <div className="flex justify-end">
        <BotaoEnviar>{tipo === "entrada" ? "Registrar entrada" : tipo === "saida" ? "Registrar saída" : "Corrigir saldo"}</BotaoEnviar>
      </div>
    </form>
  );
}
