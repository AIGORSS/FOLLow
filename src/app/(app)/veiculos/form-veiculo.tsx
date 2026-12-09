"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { buscarDadosPlaca, excluirVeiculo, salvarVeiculo } from "./actions";
import { anoDaFipe, normalizarTexto } from "@/lib/placa";
import type { EstadoForm, Veiculo } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { COMBUSTIVEIS, combustivelDe, motorizacaoDe } from "@/lib/veiculo-modelo";
import { Alerta, AreaTexto, Botao, Campo, Selecao } from "@/components/ui";
import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-enviar";

type OpcaoCliente = { id: string; nome: string };
type ItemFipe = { code: string; name: string };

async function carregarFipe(params: string): Promise<ItemFipe[]> {
  try {
    const r = await fetch(`/api/fipe${params}`);
    return r.ok ? ((await r.json()) as ItemFipe[]) : [];
  } catch {
    return [];
  }
}

const acharPorNome = (itens: ItemFipe[], nome: string) => {
  const n = normalizarTexto(nome);
  return n ? itens.find((i) => normalizarTexto(i.name) === n) : undefined;
};

/**
 * Sugestões da tabela FIPE (gratuita) para marca, modelo e ano. Os campos continuam livres:
 * as listas só ajudam a digitar mais rápido e padronizado.
 */
function useSugestoesFipe() {
  const [marcas, setMarcas] = useState<ItemFipe[]>([]);
  const [modelos, setModelos] = useState<ItemFipe[]>([]);
  const [anos, setAnos] = useState<number[]>([]);
  const [combustivelAno, setCombustivelAno] = useState<Map<number, string>>(new Map());
  const cache = useRef(new Map<string, Promise<ItemFipe[]>>());
  const marcaAtual = useRef<string | null>(null);
  const modeloAtual = useRef<string | null>(null);

  const pedir = (params: string) => {
    if (!cache.current.has(params)) cache.current.set(params, carregarFipe(params));
    return cache.current.get(params)!;
  };
  const listaMarcas = async () => {
    const m = await pedir("");
    setMarcas(m);
    return m;
  };
  async function aoMudarMarca(nome: string) {
    const marca = acharPorNome(await listaMarcas(), nome);
    if (!marca || marca.code === marcaAtual.current) return;
    marcaAtual.current = marca.code;
    modeloAtual.current = null;
    setAnos([]);
    setModelos(await pedir(`?marca=${marca.code}`));
  }
  async function aoMudarModelo(nome: string) {
    if (!marcaAtual.current) return;
    const modelo = acharPorNome(await pedir(`?marca=${marcaAtual.current}`), nome);
    if (!modelo || modelo.code === modeloAtual.current) return;
    modeloAtual.current = modelo.code;
    const itens = await pedir(`?marca=${marcaAtual.current}&modelo=${modelo.code}`);
    setAnos([...new Set(itens.map((i) => anoDaFipe(i.name)).filter((a): a is number => a !== null))].sort((a, b) => b - a));
    // "2018 Gasolina": o combustível do ano ajuda quando o nome do modelo não diz "Flex".
    setCombustivelAno(new Map(itens.map((i) => [anoDaFipe(i.name) ?? 0, i.name.replace(/^\S+\s*/, "")] as [number, string])));
    return modelo.name;
  }
  return { marcas, modelos, anos, combustivelAno, listaMarcas, aoMudarMarca, aoMudarModelo };
}

const inicial = (v?: Veiculo, clienteId?: string): Record<string, string> => ({
  cliente_id: v?.cliente_id ?? clienteId ?? "",
  placa: v ? formatarPlaca(v.placa) : "",
  marca: v?.marca ?? "",
  modelo: v?.modelo ?? "",
  ano: v?.ano?.toString() ?? "",
  cor: v?.cor ?? "",
  motorizacao: v?.motorizacao ?? "",
  combustivel: v?.combustivel ?? "",
  chassi: v?.chassi ?? "",
  km_atual: v?.km_atual?.toString() ?? "",
  observacoes: v?.observacoes ?? "",
});

export function FormVeiculo({
  veiculo, clientes, clienteId, somenteLeitura = false, consultaPlaca = false,
}: { veiculo?: Veiculo; clientes: OpcaoCliente[]; clienteId?: string; somenteLeitura?: boolean; consultaPlaca?: boolean }) {
  const [estado, acao] = useActionState<EstadoForm, FormData>(
    salvarVeiculo.bind(null, veiculo?.id ?? null),
    { valores: inicial(veiculo, clienteId) },
  );
  const v = estado.valores ?? inicial(veiculo, clienteId);
  const e = estado.campos ?? {};
  const form = useRef<HTMLFormElement>(null);
  const fipe = useSugestoesFipe();
  const [buscando, iniciarBusca] = useTransition();
  const [consulta, setConsulta] = useState<{ tipo: "erro" | "sucesso" | "info"; texto: string } | null>(null);

  /** Preenche motorização e combustível pelo nome FIPE, sem apagar o que a pessoa digitou. */
  function preencherMotor(nomeModelo: string, ano?: string) {
    const campos = form.current?.elements;
    const motor = campos?.namedItem("motorizacao") as HTMLInputElement | null;
    const comb = campos?.namedItem("combustivel") as HTMLSelectElement | null;
    const m = motorizacaoDe(nomeModelo);
    if (motor && m && (!motor.value || motor.dataset.auto === "1")) { motor.value = m; motor.dataset.auto = "1"; }
    const c = combustivelDe(nomeModelo, ano ? fipe.combustivelAno.get(Number(ano)) : null);
    if (comb && c && (!comb.value || comb.dataset.auto === "1")) { comb.value = c; comb.dataset.auto = "1"; }
  }

  function buscarPlaca() {
    const campos = form.current?.elements;
    const placa = (campos?.namedItem("placa") as HTMLInputElement | null)?.value ?? "";
    setConsulta(null);
    iniciarBusca(async () => {
      const r = await buscarDadosPlaca(placa);
      if (!r.dados) {
        setConsulta({ tipo: "erro", texto: r.erro ?? "Não foi possível consultar a placa." });
        return;
      }
      for (const nome of ["marca", "modelo", "ano", "cor"] as const) {
        const campo = campos?.namedItem(nome) as HTMLInputElement | null;
        if (campo && r.dados[nome]) campo.value = r.dados[nome];
      }
      setConsulta(r.aviso
        ? { tipo: "erro", texto: `${r.aviso} Dados preenchidos; confira antes de salvar.` }
        : { tipo: "sucesso", texto: "Dados preenchidos pela placa. Confira antes de salvar." });
      const { marca, modelo } = r.dados;
      void fipe.aoMudarMarca(marca).then(() => fipe.aoMudarModelo(modelo));
    });
  }

  return (
    <form ref={form} action={acao} className="flex flex-col gap-4">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      <fieldset disabled={somenteLeitura} className="grid gap-4 sm:grid-cols-2">
        <Selecao rotulo="Cliente (proprietário)" name="cliente_id" required defaultValue={v.cliente_id} erro={e.cliente_id} className="sm:col-span-2">
          <option value="" disabled>Selecione…</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Selecao>
        <div className="flex items-end gap-2">
          <Campo
            rotulo="Placa" name="placa" required autoCapitalize="characters" autoComplete="off" maxLength={8}
            placeholder="ABC1D23" defaultValue={v.placa} erro={e.placa} className="flex-1"
            onInput={(ev) => { ev.currentTarget.value = ev.currentTarget.value.toUpperCase(); }}
          />
          {consultaPlaca && !somenteLeitura && (
            <Botao type="button" variante="secundario" onClick={buscarPlaca} disabled={buscando} className={e.placa ? "mb-7" : ""}>
              {buscando ? "Buscando…" : "Buscar dados"}
            </Botao>
          )}
        </div>
        <Campo rotulo="Km atual" name="km_atual" inputMode="numeric" defaultValue={v.km_atual} erro={e.km_atual} />
        {consulta && <div className="sm:col-span-2"><Alerta tipo={consulta.tipo}>{consulta.texto}</Alerta></div>}
        <Campo
          rotulo="Marca" name="marca" placeholder="Fiat" defaultValue={v.marca} erro={e.marca} list="fipe-marcas" autoComplete="off"
          onFocus={() => { void fipe.listaMarcas(); }}
          onChange={(ev) => { void fipe.aoMudarMarca(ev.currentTarget.value); }}
        />
        <Campo
          rotulo="Modelo" name="modelo" placeholder="Uno 1.0" defaultValue={v.modelo} erro={e.modelo} list="fipe-modelos" autoComplete="off"
          dica={fipe.modelos.length ? "Sugestões da tabela FIPE" : undefined}
          onFocus={(ev) => { const marca = (ev.currentTarget.form?.elements.namedItem("marca") as HTMLInputElement | null)?.value; if (marca) void fipe.aoMudarMarca(marca); }}
          onChange={(ev) => { const nome = ev.currentTarget.value; preencherMotor(nome); void fipe.aoMudarModelo(nome); }}
        />
        <Campo rotulo="Ano" name="ano" inputMode="numeric" maxLength={4} defaultValue={v.ano} erro={e.ano} list="fipe-anos" autoComplete="off"
          onFocus={(ev) => { const modelo = (ev.currentTarget.form?.elements.namedItem("modelo") as HTMLInputElement | null)?.value; if (modelo) void fipe.aoMudarModelo(modelo); }}
          onChange={(ev) => { const modelo = (ev.currentTarget.form?.elements.namedItem("modelo") as HTMLInputElement | null)?.value; if (modelo && ev.currentTarget.value.length === 4) preencherMotor(modelo, ev.currentTarget.value); }}
        />
        <datalist id="fipe-marcas">{fipe.marcas.map((m) => <option key={m.code} value={m.name} />)}</datalist>
        <datalist id="fipe-modelos">{fipe.modelos.map((m) => <option key={m.code} value={m.name} />)}</datalist>
        <datalist id="fipe-anos">{fipe.anos.map((a) => <option key={a} value={a} />)}</datalist>
        <Campo rotulo="Cor" name="cor" defaultValue={v.cor} erro={e.cor} />
        <Campo rotulo="Motorização" name="motorizacao" maxLength={40} placeholder="1.0 Turbo" defaultValue={v.motorizacao} erro={e.motorizacao}
          dica="Preenchida pela tabela FIPE quando você escolhe o modelo" onInput={(ev) => { ev.currentTarget.dataset.auto = ""; }} />
        <Selecao rotulo="Combustível" name="combustivel" defaultValue={v.combustivel} erro={e.combustivel}
          onChange={(ev) => { ev.currentTarget.dataset.auto = ""; }}>
          <option value="">—</option>
          {COMBUSTIVEIS.map((c) => <option key={c} value={c}>{c}</option>)}
        </Selecao>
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
