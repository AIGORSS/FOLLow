"use client";
import { useActionState, useRef, useState } from "react";
import { salvarCliente } from "./actions";
import type { Cliente, EstadoForm } from "@/lib/tipos";
import { formatarDocumento, formatarTelefone } from "@/lib/validacao";
import { Alerta, AreaTexto, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { useBuscaCep } from "@/components/usar-busca-cep";
import { INDICADORES_IE, UFS } from "@/lib/fiscal";

const inicial = (c?: Cliente): Record<string, string> => ({
  tipo_pessoa: c?.tipo_pessoa ?? "PF",
  nome: c?.nome ?? "",
  documento: formatarDocumento(c?.documento),
  telefone: formatarTelefone(c?.telefone),
  email: c?.email ?? "",
  cep: c?.cep ?? "",
  // Cadastro antigo só tinha o endereço em uma linha: ele vira o logradouro para conferir e completar.
  logradouro: c?.logradouro ?? (c?.endereco && !c?.logradouro ? c.endereco : ""),
  numero: c?.numero ?? "",
  complemento: c?.complemento ?? "",
  bairro: c?.bairro ?? "",
  municipio: c?.municipio ?? "",
  uf: c?.uf ?? "",
  codigo_ibge: c?.codigo_ibge ?? "",
  nome_fantasia: c?.nome_fantasia ?? "",
  indicador_ie: c?.indicador_ie ?? "",
  inscricao_estadual: c?.inscricao_estadual ?? "",
  inscricao_municipal: c?.inscricao_municipal ?? "",
  email_nota: c?.email_nota ?? "",
  observacoes: c?.observacoes ?? "",
  aceita_marketing: c?.aceita_marketing ? "on" : "",
});

function Subtitulo({ titulo, descricao }: { titulo: string; descricao?: string }) {
  return (
    <div className="sm:col-span-2 mt-2 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-semibold text-slate-800">{titulo}</h3>
      {descricao && <p className="text-xs text-slate-500">{descricao}</p>}
    </div>
  );
}

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function FormCliente({ cliente, somenteLeitura = false }: { cliente?: Cliente; somenteLeitura?: boolean }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(
    salvarCliente.bind(null, cliente?.id ?? null),
    { valores: inicial(cliente) },
  );
  const v = estado.valores ?? inicial(cliente);
  const e = estado.campos ?? {};
  const [tipo, setTipo] = useState(v.tipo_pessoa);
  const [indicadorIe, setIndicadorIe] = useState(v.indicador_ie ?? "");
  const form = useRef<HTMLFormElement>(null);
  const cep = useBuscaCep(form);

  return (
    <form ref={form} action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <fieldset disabled={somenteLeitura} className="grid gap-4 sm:grid-cols-2">
        <Selecao key={`tipo-${v.tipo_pessoa}`} rotulo="Tipo" name="tipo_pessoa" defaultValue={v.tipo_pessoa} onChange={(ev) => setTipo(ev.target.value)}>
          <option value="PF">Pessoa física</option>
          <option value="PJ">Pessoa jurídica</option>
        </Selecao>
        <Campo rotulo={tipo === "PJ" ? "CNPJ" : "CPF"} name="documento" inputMode="numeric" defaultValue={v.documento} erro={e.documento} />
        <Campo rotulo={tipo === "PJ" ? "Razão social" : "Nome completo"} name="nome" required defaultValue={v.nome} erro={e.nome} className="sm:col-span-2"
          dica={tipo === "PJ" ? "Como está no cartão CNPJ: é o nome que sai na nota." : undefined} />
        {tipo === "PJ" && <Campo rotulo="Nome fantasia" name="nome_fantasia" defaultValue={v.nome_fantasia} erro={e.nome_fantasia} className="sm:col-span-2" />}
        <Campo rotulo="Telefone / WhatsApp" name="telefone" type="tel" inputMode="tel" placeholder="(11) 99999-8888" defaultValue={v.telefone} erro={e.telefone} />
        <Campo rotulo="E-mail" name="email" type="email" defaultValue={v.email} erro={e.email} />

        <Subtitulo titulo="Endereço" descricao={tipo === "PJ" ? "Completo, com o código IBGE do município: a nota fiscal exige." : undefined} />
        <div className="flex items-end gap-2">
          <Campo rotulo="CEP" name="cep" inputMode="numeric" defaultValue={v.cep} erro={e.cep} className="flex-1" placeholder="00000-000" />
          {!somenteLeitura && (
            <button type="button" onClick={() => void cep.buscar()} disabled={cep.buscando}
              className="botao-3d botao-3d-claro min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold disabled:opacity-60">
              {cep.buscando ? "Buscando…" : "Buscar CEP"}
            </button>
          )}
        </div>
        <div className="self-end text-sm text-slate-600" aria-live="polite">{cep.aviso}</div>
        <Campo rotulo="Logradouro" name="logradouro" defaultValue={v.logradouro} erro={e.logradouro} className="sm:col-span-2" placeholder="Rua, avenida…" />
        <Campo rotulo="Número" name="numero" defaultValue={v.numero} erro={e.numero} />
        <Campo rotulo="Complemento" name="complemento" defaultValue={v.complemento} erro={e.complemento} />
        <Campo rotulo="Bairro" name="bairro" defaultValue={v.bairro} erro={e.bairro} />
        <Campo rotulo="Município" name="municipio" defaultValue={v.municipio} erro={e.municipio} />
        <Selecao key={`uf-${v.uf}`} rotulo="UF" name="uf" defaultValue={v.uf} erro={e.uf}>
          <option value="">—</option>
          {Object.keys(UFS).sort().map((uf) => <option key={uf} value={uf}>{uf}</option>)}
        </Selecao>
        <Campo rotulo="Código IBGE do município" name="codigo_ibge" inputMode="numeric" defaultValue={v.codigo_ibge} erro={e.codigo_ibge}
          dica="7 dígitos. O botão Buscar CEP preenche." />

        {tipo === "PJ" && (
          <>
            <Subtitulo titulo="Dados para nota fiscal" descricao="Usados quando a empresa for o tomador da nota de serviço ou o destinatário da nota de peças." />
            <Selecao key={`indicador_ie-${v.indicador_ie}`} rotulo="Inscrição estadual" name="indicador_ie" defaultValue={v.indicador_ie} erro={e.indicador_ie}
              onChange={(ev) => setIndicadorIe(ev.target.value)}
              dica={INDICADORES_IE.find((i) => i.valor === indicadorIe)?.dica ?? "Na dúvida, confira no cartão CNPJ ou pergunte ao financeiro do cliente."}>
              <option value="">Escolha…</option>
              {INDICADORES_IE.map((i) => <option key={i.valor} value={i.valor}>{i.rotulo}</option>)}
            </Selecao>
            <Campo rotulo={indicadorIe === "contribuinte" ? "Número da inscrição estadual" : "Inscrição estadual (se tiver)"} name="inscricao_estadual"
              inputMode="numeric" defaultValue={v.inscricao_estadual} erro={e.inscricao_estadual} dica="Só números." />
            <Campo rotulo="Inscrição municipal" name="inscricao_municipal" defaultValue={v.inscricao_municipal} erro={e.inscricao_municipal}
              dica="Opcional. Alguns municípios pedem na nota de serviço." />
            <Campo rotulo="E-mail para envio das notas" name="email_nota" type="email" defaultValue={v.email_nota} erro={e.email_nota}
              dica="Financeiro do cliente. Vazio usa o e-mail acima." />
          </>
        )}

        <Subtitulo titulo="Outros" />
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
