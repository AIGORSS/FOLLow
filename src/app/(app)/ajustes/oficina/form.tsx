"use client";
import { useActionState } from "react";
import { salvarOficina } from "../actions";
import { Alerta, Campo } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { STATUS_NOTIFICAVEIS } from "@/lib/notificacoes";

export function FormOficina({ inicial, emailConfigurado }: { inicial: Record<string, string>; emailConfigurado: boolean }) {
  const [estado, acao] = useActionState(salvarOficina, { valores: inicial });
  const v = estado.valores ?? inicial;
  const e = estado.campos ?? {};
  const avisar = new Set((v.notificar_status ?? "").split(",").filter(Boolean));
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
      <h2 className="mt-2 font-semibold">Orçamentos e garantia</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Margem padrão sobre o custo das peças (%)" name="margem_pecas" inputMode="decimal" required
          defaultValue={v.margem_pecas} erro={e.margem_pecas} dica="Ex.: custo R$ 100 com margem 30% → venda R$ 130" />
        <Campo rotulo="Validade do orçamento (dias)" name="validade_orcamento_dias" inputMode="numeric" required
          defaultValue={v.validade_orcamento_dias} erro={e.validade_orcamento_dias} />
        <Campo rotulo="Garantia dos serviços (dias)" name="garantia_dias" inputMode="numeric" required
          defaultValue={v.garantia_dias} erro={e.garantia_dias} dica="Contada a partir da entrega. Use 0 para não registrar garantia." />
      </div>
      <h2 className="mt-2 font-semibold">Avisos ao cliente</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-slate-600">
          Quando o carro chegar nestas etapas, a mensagem para o cliente fica pronta no painel e no atendimento
          (envio pelo WhatsApp com 1 clique).
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {STATUS_NOTIFICAVEIS.map((s) => (
            <label key={s.status} className="flex min-h-11 items-center gap-3 rounded-lg border border-slate-200 px-3 text-sm">
              <input type="checkbox" name="notificar_status" value={s.status} defaultChecked={avisar.has(s.status)} className="h-5 w-5 accent-marca-600" />
              {s.descricao}
            </label>
          ))}
        </div>
        <label className={`mt-2 flex items-start gap-3 text-sm ${emailConfigurado ? "" : "text-slate-500"}`}>
          <input type="checkbox" name="notificar_email" defaultChecked={emailConfigurado && v.notificar_email === "on"} disabled={!emailConfigurado} className="mt-0.5 h-5 w-5 accent-marca-600" />
          <span>
            Enviar também por e-mail, automaticamente, para clientes com e-mail cadastrado.
            {!emailConfigurado && <span className="block text-xs">Indisponível: o envio de e-mail não está configurado no servidor (RESEND_API_KEY e EMAIL_REMETENTE).</span>}
          </span>
        </label>
      </fieldset>
      <div className="flex justify-end"><BotaoEnviar>Salvar</BotaoEnviar></div>
    </form>
  );
}
