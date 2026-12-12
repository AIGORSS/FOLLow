"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { criarAtendimento, procurarPlaca, type VeiculoEncontrado } from "../actions";
import { AreaTexto, Alerta, Botao, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { formatarPlaca, normalizarPlaca, validarPlaca } from "@/lib/validacao";
import { BotaoLerDaFoto } from "@/components/checklist/leitor";
import { extrairPlacas } from "@/lib/leitura";
import { escolherModelo } from "@/lib/checklist";
import { TIPOS_VEICULO, type TipoVeiculo } from "@/lib/tipos";
import { MarcaModeloSimples } from "@/components/veiculo/campos-marca-modelo";

type OpcaoModelo = { id: string; nome: string; padrao: boolean; tipo_veiculo?: TipoVeiculo | null };
type OpcaoCliente = { id: string; rotulo: string };

/**
 * Novo atendimento em uma tela: digita a placa; se o carro já existe, puxa cliente e veículo;
 * se não existe, cadastra cliente e veículo ali mesmo.
 */
export type DoAgendamento = { id: string; nome: string; telefone: string; veiculo: string; relato: string };

export function FormNovoAtendimento({
  modelos, clientes, inicial, agendamento,
}: { modelos: OpcaoModelo[]; clientes: OpcaoCliente[]; inicial?: { placa: string; veiculo?: VeiculoEncontrado }; agendamento?: DoAgendamento }) {
  const [estado, acao] = useActionState(criarAtendimento, {});
  // Vindo da agenda, nome, telefone, veículo e serviço já chegam preenchidos.
  const v = estado.valores ?? (agendamento
    ? { cliente_nome: agendamento.nome, cliente_telefone: agendamento.telefone, modelo: agendamento.veiculo, relato_cliente: agendamento.relato }
    : {});
  const e = estado.campos ?? {};
  const [placa, setPlaca] = useState(inicial?.placa ?? v.placa ?? "");
  // undefined = ainda não buscou; null = placa nova; objeto = carro já cadastrado.
  const [achado, setAchado] = useState<VeiculoEncontrado | null | undefined>(
    estado.valores ? (v.veiculo_id ? undefined : v.placa ? null : undefined) : inicial ? (inicial.veiculo ?? null) : undefined,
  );
  const [clienteNovo, setClienteNovo] = useState(!v.cliente_id);
  const [erroBusca, setErroBusca] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();
  // Modelo de check-list: escolhido pelo tipo do veículo e pelo relato até o usuário escolher um manualmente.
  const tipoInicial = (v.tipo_veiculo || inicial?.veiculo?.tipo || "carro") as TipoVeiculo;
  const [tipo, setTipo] = useState<TipoVeiculo>(tipoInicial);
  const [relato, setRelato] = useState(v.relato_cliente ?? "");
  const escolhaInicial = escolherModelo(v.relato_cliente ?? "", tipoInicial, modelos);
  const [modeloId, setModeloId] = useState(v.modelo_id ?? escolhaInicial.modelo?.id ?? "");
  const [modeloManual, setModeloManual] = useState(Boolean(v.modelo_id));
  const [sugestao, setSugestao] = useState<string | null>(v.modelo_id ? null : dicaEscolha(escolhaInicial, tipoInicial));

  function reescolher(novoRelato: string, novoTipo: TipoVeiculo) {
    if (modeloManual) return;
    const e = escolherModelo(novoRelato, novoTipo, modelos);
    setModeloId(e.modelo?.id ?? "");
    setSugestao(dicaEscolha(e, novoTipo));
  }
  function mudarTipo(t: TipoVeiculo) { setTipo(t); reescolher(relato, t); }
  // Carro já cadastrado: o tipo dele vale para a escolha do modelo.
  const [tipoDoAchado, setTipoDoAchado] = useState<string | null | undefined>(inicial?.veiculo?.tipo);
  if (achado && achado.tipo && achado.tipo !== tipoDoAchado) {
    setTipoDoAchado(achado.tipo);
    setTipo(achado.tipo);
    reescolher(relato, achado.tipo);
  }

  function buscar(valor = placa) {
    const p = normalizarPlaca(valor);
    setErroBusca(null);
    if (!validarPlaca(p)) { setErroBusca("Digite uma placa válida (ABC1234 ou ABC1D23)."); return; }
    iniciar(async () => {
      const r = await procurarPlaca(p);
      if (r.erro) { setErroBusca(r.erro); return; }
      setAchado(r.veiculo ?? null);
    });
  }

  return (
    <form action={acao} className="flex flex-col gap-5">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {agendamento && <input type="hidden" name="agendamento_id" value={agendamento.id} />}

      <section className="flex flex-col gap-2">
        <label htmlFor="placa" className="text-sm font-medium text-slate-700">Placa do veículo</label>
        <div className="flex gap-2">
          <input
            id="placa"
            name="placa"
            value={placa}
            onChange={(ev) => {
              const novo = ev.target.value.toUpperCase();
              setPlaca(novo);
              setAchado(undefined);
              if (validarPlaca(normalizarPlaca(novo)) && normalizarPlaca(novo).length === 7) buscar(novo);
            }}
            placeholder="ABC1D23"
            autoCapitalize="characters"
            autoComplete="off"
            autoFocus={!inicial?.placa}
            maxLength={8}
            aria-invalid={e.placa ? true : undefined}
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xl uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-marca-500"
          />
          <Botao type="button" variante="secundario" onClick={() => buscar()} disabled={buscando} className="min-h-12">
            {buscando ? "Buscando…" : "Buscar"}
          </Botao>
        </div>
        <BotaoLerDaFoto
          rotulo="Ler placa pela câmera"
          caracteres="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789- "
          extrair={extrairPlacas}
          onEscolher={(p) => { setPlaca(p); setAchado(undefined); buscar(p); }}
        />
        {(erroBusca || e.placa) && <p className="text-sm text-red-700">{erroBusca ?? e.placa}</p>}
      </section>

      {achado && (
        <section className="rounded-xl border border-green-200 bg-green-50 p-4">
          <input type="hidden" name="veiculo_id" value={achado.id} />
          <p className="text-xs font-semibold uppercase tracking-wide text-green-700">Veículo encontrado</p>
          <p className="mt-1 font-semibold">{achado.placa}{achado.descricao && ` · ${achado.descricao}`}</p>
          <p className="text-sm text-slate-700">Cliente: {achado.cliente}</p>
          {achado.aberto && (
            <div className="mt-3">
              <Alerta tipo="info">
                Este carro já tem o atendimento nº {achado.aberto.numero} em aberto.{" "}
                <Link href={`/atendimentos/${achado.aberto.id}`} className="font-semibold underline">Abrir o atendimento existente</Link>
              </Alerta>
            </div>
          )}
        </section>
      )}

      {achado === null && (
        <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <p className="font-semibold">Carro novo na oficina</p>
            <p className="text-sm text-slate-600">Placa {formatarPlaca(normalizarPlaca(placa))} não cadastrada. Preencha abaixo e o cadastro é feito junto.</p>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold text-slate-700">Cliente</legend>
            <div className="flex gap-2" role="radiogroup" aria-label="Tipo de cliente">
              {[{ novo: true, rotulo: "Cliente novo" }, { novo: false, rotulo: "Já cadastrado" }].map((o) => (
                <button
                  key={o.rotulo}
                  type="button"
                  role="radio"
                  aria-checked={clienteNovo === o.novo}
                  onClick={() => setClienteNovo(o.novo)}
                  className="botao-3d botao-3d-claro min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 aria-checked:border-marca-600 aria-checked:bg-marca-50 aria-checked:text-marca-700"
                >
                  {o.rotulo}
                </button>
              ))}
            </div>
            {clienteNovo ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Nome" name="cliente_nome" required defaultValue={v.cliente_nome} erro={e.cliente_nome} autoComplete="off" />
                <Campo rotulo="Telefone (WhatsApp)" name="cliente_telefone" inputMode="tel" defaultValue={v.cliente_telefone} erro={e.cliente_telefone} placeholder="(11) 98888-7777" />
              </div>
            ) : (
              <Selecao rotulo="Cliente" name="cliente_id" required defaultValue={v.cliente_id ?? ""} erro={e.cliente_id}>
                <option value="" disabled>Selecione…</option>
                {clientes.map((c) => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
              </Selecao>
            )}
          </fieldset>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold text-slate-700">Veículo</legend>
            <MarcaModeloSimples
              marcaInicial={v.marca} modeloInicial={v.modelo} motorizacaoInicial={v.motorizacao}
              versaoInicial={v.versao} combustivelInicial={v.combustivel}
              erros={{ marca: e.marca, modelo: e.modelo, motorizacao: e.motorizacao, versao: e.versao }}
            />
            <Campo rotulo="Ano" name="ano" inputMode="numeric" maxLength={4} defaultValue={v.ano} erro={e.ano} />
            <Campo rotulo="Cor" name="cor" defaultValue={v.cor} erro={e.cor} />
          </fieldset>
        </section>
      )}

      <AreaTexto rotulo="O que o cliente relatou" name="relato_cliente" rows={3}
        placeholder="Ex.: barulho ao frear, luz da injeção acesa…" defaultValue={v.relato_cliente}
        onChange={(ev) => { setRelato(ev.target.value); reescolher(ev.target.value, tipo); }} />
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Tipo de veículo</legend>
        <div className="flex flex-wrap gap-2">
          {TIPOS_VEICULO.map((t) => (
            <label key={t.valor}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm font-medium ${tipo === t.valor ? "border-marca-500 bg-marca-50 text-marca-800" : "border-slate-300 text-slate-700"}`}>
              <input type="radio" name="tipo_veiculo" value={t.valor} checked={tipo === t.valor} onChange={() => mudarTipo(t.valor)} className="sr-only" />
              {t.rotulo}
            </label>
          ))}
        </div>
      </fieldset>
      <Selecao rotulo="Modelo de check-list" name="modelo_id" required value={modeloId} erro={e.modelo_id}
        dica={sugestao ?? undefined}
        onChange={(ev) => { setModeloId(ev.target.value); setModeloManual(true); setSugestao(null); }}>
        {modelos.map((m) => (
          <option key={m.id} value={m.id}>
            {m.nome}{m.tipo_veiculo && m.tipo_veiculo !== tipo ? ` (para ${TIPOS_VEICULO.find((t) => t.valor === m.tipo_veiculo)?.rotulo.toLowerCase()})` : ""}
          </option>
        ))}
      </Selecao>
      <div className="flex justify-end">
        <BotaoEnviar pendente="Abrindo…" disabled={achado === undefined}>Abrir atendimento e fazer check-list</BotaoEnviar>
      </div>
      {achado === undefined && <p className="-mt-3 text-right text-xs text-slate-500">Busque a placa para continuar.</p>}
    </form>
  );
}

function dicaEscolha(e: ReturnType<typeof escolherModelo>, tipo: TipoVeiculo): string | null {
  if (!e.modelo) return null;
  const nomeTipo = TIPOS_VEICULO.find((t) => t.valor === tipo)?.rotulo.toLowerCase() ?? "veículo";
  if (e.motivo === "relato") return `Sugerido pelo relato: ${e.modelo.nome}`;
  if (e.motivo === "tipo") return `Escolhido por ser ${nomeTipo}: ${e.modelo.nome}`;
  return null;
}
