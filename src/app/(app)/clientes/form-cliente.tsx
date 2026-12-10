"use client";
import { useActionState, useState } from "react";
import { salvarCliente } from "./actions";
import type { Cliente, EstadoForm } from "@/lib/tipos";
import { formatarDocumento, formatarTelefone } from "@/lib/validacao";
import { Alerta, AreaTexto, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";

const inicial = (c?: Cliente): Record<string, string> => ({
  tipo_pessoa: c?.tipo_pessoa ?? "PF",
  nome: c?.nome ?? "",
  documento: formatarDocumento(c?.documento),
  telefone: formatarTelefone(c?.telefone),
  email: c?.email ?? "",
  cep: c?.cep ?? "",
  endereco: c?.endereco ?? "",
  observacoes: c?.observacoes ?? "",
  aceita_marketing: c?.aceita_marketing ? "on" : "",
});

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function FormCliente({ cliente, somenteLeitura = false }: { cliente?: Cliente; somenteLeitura?: boolean }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(
    salvarCliente.bind(null, cliente?.id ?? null),
    { valores: inicial(cliente) },
  );
  const v = estado.valores ?? inicial(cliente);
  const e = estado.campos ?? {};
  const [tipo, setTipo] = useState(v.tipo_pessoa);

  return (
    <form action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <fieldset disabled={somenteLeitura} className="grid gap-4 sm:grid-cols-2">
        <Selecao rotulo="Tipo" name="tipo_pessoa" defaultValue={v.tipo_pessoa} onChange={(ev) => setTipo(ev.target.value)}>
          <option value="PF">Pessoa física</option>
          <option value="PJ">Pessoa jurídica</option>
        </Selecao>
        <Campo rotulo={tipo === "PJ" ? "CNPJ" : "CPF"} name="documento" inputMode="numeric" defaultValue={v.documento} erro={e.documento} />
        <Campo rotulo={tipo === "PJ" ? "Razão social / nome fantasia" : "Nome completo"} name="nome" required defaultValue={v.nome} erro={e.nome} className="sm:col-span-2" />
        <Campo rotulo="Telefone / WhatsApp" name="telefone" type="tel" inputMode="tel" placeholder="(11) 99999-8888" defaultValue={v.telefone} erro={e.telefone} />
        <Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email} erro={e.email} />
        <Campo rotulo="CEP" name="cep" inputMode="numeric" defaultValue={v.cep} erro={e.cep} />
        <Campo rotulo="Endereço" name="endereco" defaultValue={v.endereco} erro={e.endereco} />
        <AreaTexto rotulo="Observações" name="observacoes" defaultValue={v.observacoes} className="sm:col-span-2" />
        <label className="flex items-start gap-3 text-sm sm:col-span-2">
          <input type="checkbox" name="aceita_marketing" defaultChecked={v.aceita_marketing === "on"} className="mt-0.5 h-5 w-5 accent-marca-600" />
          <span>
            O cliente aceita receber promoções e novidades pelo WhatsApp
            <span className="block text-xs text-slate-500">
              Opcional e separado dos avisos do serviço. Marque só com a autorização do cliente.
              {cliente?.marketing_em && ` Última escolha em ${dataCurta(cliente.marketing_em)}.`}
            </span>
          </span>
        </label>
      </fieldset>
      {!somenteLeitura && (
        <div className="flex justify-end">
          <BotaoEnviar>{cliente ? "Salvar alterações" : "Cadastrar cliente"}</BotaoEnviar>
        </div>
      )}
    </form>
  );
}
