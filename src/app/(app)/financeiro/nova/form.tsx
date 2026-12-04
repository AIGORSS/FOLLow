"use client";
import { useActionState, useState } from "react";
import { criarDespesa } from "../actions";
import { Alerta, AreaTexto, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { NOMES_CATEGORIA, type CategoriaDespesa } from "@/lib/financeiro";
import { NOMES_FORMA, type FormaPagamento } from "@/lib/os";

export function FormDespesa({ hoje, fornecedores }: { hoje: string; fornecedores: { id: string; nome: string }[] }) {
  const [estado, acao] = useActionState(criarDespesa, {});
  const v = estado.valores ?? {};
  const e = estado.campos ?? {};
  const [paga, setPaga] = useState(v.paga === "on");

  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      <Campo rotulo="Descrição" name="descricao" required maxLength={200} placeholder="Ex.: Aluguel do galpão" defaultValue={v.descricao} erro={e.descricao} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Valor (R$)" name="valor" inputMode="decimal" required autoComplete="off" placeholder="0,00" defaultValue={v.valor} erro={e.valor} />
        <Campo rotulo="Vencimento" name="vencimento" type="date" required defaultValue={v.vencimento ?? hoje} erro={e.vencimento} />
        <Selecao rotulo="Categoria" name="categoria" defaultValue={v.categoria ?? "outros"} erro={e.categoria}>
          {(Object.keys(NOMES_CATEGORIA) as CategoriaDespesa[]).map((c) => <option key={c} value={c}>{NOMES_CATEGORIA[c]}</option>)}
        </Selecao>
        {fornecedores.length > 0 && (
          <Selecao rotulo="Fornecedor (opcional)" name="fornecedor_id" defaultValue={v.fornecedor_id ?? ""} erro={e.fornecedor_id}>
            <option value="">—</option>
            {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </Selecao>
        )}
        <Selecao rotulo="Repetir" name="repetir" defaultValue={v.repetir ?? "1"} erro={e.repetir} dica="Contas fixas: cria uma por mês, no mesmo dia">
          <option value="1">Não repetir</option>
          {[2, 3, 6, 12].map((n) => <option key={n} value={n}>Por {n} meses</option>)}
        </Selecao>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
        <input type="checkbox" name="paga" checked={paga} onChange={(ev) => setPaga(ev.target.checked)} className="h-5 w-5 accent-marca-600" />
        Já foi paga hoje
      </label>
      {paga && (
        <Selecao rotulo="Pago com" name="forma" defaultValue={v.forma ?? "pix"} erro={e.forma} className="sm:w-1/2">
          {(Object.keys(NOMES_FORMA) as FormaPagamento[]).map((f) => <option key={f} value={f}>{NOMES_FORMA[f]}</option>)}
        </Selecao>
      )}
      <AreaTexto rotulo="Observação (opcional)" name="observacao" maxLength={300} rows={2} defaultValue={v.observacao} erro={e.observacao} />
      <BotaoEnviar className="self-start">Salvar despesa</BotaoEnviar>
    </form>
  );
}
