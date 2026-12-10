"use client";
import { useActionState } from "react";
import { salvarRegras } from "../actions";
import { Alerta, Botao, Campo } from "@/components/ui";
import { formatarTelefone } from "@/lib/validacao";

export type Regras = { dias_teste: number; dias_carencia: number; apos_carencia: "somente_leitura" | "bloqueio"; avisar_dias: number; contato_whatsapp: string | null };

export function FormRegras({ regras }: { regras: Regras }) {
  const [estado, acao, pendente] = useActionState(salvarRegras, {});
  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Teste grátis (dias)" name="dias_teste" inputMode="numeric" defaultValue={regras.dias_teste} dica="Começa quando você libera a oficina. 0 = sem teste." />
        <Campo rotulo="Avisar antes de vencer (dias)" name="avisar_dias" inputMode="numeric" defaultValue={regras.avisar_dias} dica="Faixa no app e notificação ao dono." />
        <Campo rotulo="Carência depois de vencer (dias)" name="dias_carencia" inputMode="numeric" defaultValue={regras.dias_carencia} dica="Continua usando normalmente, com aviso." />
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Depois da carência</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="flex min-h-11 items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm">
            <input type="radio" name="apos_carencia" value="somente_leitura" defaultChecked={regras.apos_carencia === "somente_leitura"} className="mt-0.5 size-5" />
            <span><span className="font-semibold">Só consulta</span><br /><span className="text-xs text-slate-500">A equipe vê tudo, mas não cria nem edita. Links dos clientes continuam funcionando.</span></span>
          </label>
          <label className="flex min-h-11 items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm">
            <input type="radio" name="apos_carencia" value="bloqueio" defaultChecked={regras.apos_carencia === "bloqueio"} className="mt-0.5 size-5" />
            <span><span className="font-semibold">Bloqueio total</span><br /><span className="text-xs text-slate-500">Ninguém da equipe entra até renovar.</span></span>
          </label>
        </div>
      </fieldset>
      <Campo rotulo="Seu WhatsApp para as oficinas falarem com você" name="contato_whatsapp" inputMode="tel"
        defaultValue={regras.contato_whatsapp ? formatarTelefone(regras.contato_whatsapp) : ""} placeholder="(81) 99999-9999"
        dica="Aparece no aviso de vencimento e na tela de bloqueio, com o botão “Falar com a AutoSyn”." />
      <Botao type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Salvar regras"}</Botao>
    </form>
  );
}
