"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { buscarDadosPlaca, excluirVeiculo, salvarVeiculo } from "./actions";
import { TIPOS_VEICULO, type EstadoForm, type Veiculo } from "@/lib/tipos";
import { formatarPlaca } from "@/lib/validacao";
import { COMBUSTIVEIS, combustivelDe, motorizacaoDe } from "@/lib/veiculo-modelo";
import { Alerta, AreaTexto, Botao, Campo, Selecao } from "@/components/ui";
import { BotaoConfirmar, BotaoEnviar } from "@/components/botao-enviar";
import { CamposMarcaModelo, type InfoVersao } from "@/components/veiculo/campos-marca-modelo";

type OpcaoCliente = { id: string; nome: string };
const inicial = (v?: Veiculo, clienteId?: string): Record<string, string> => ({
  cliente_id: v?.cliente_id ?? clienteId ?? "",
  placa: v ? formatarPlaca(v.placa) : "",
  marca: v?.marca ?? "",
  modelo: v?.modelo ?? "",
  versao: v?.versao ?? "",
  ano: v?.ano?.toString() ?? "",
  cor: v?.cor ?? "",
  motorizacao: v?.motorizacao ?? "",
  combustivel: v?.combustivel ?? "",
  tipo: v?.tipo ?? "carro",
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
  const [marca, setMarca] = useState(v.marca ?? "");
  const [modelo, setModelo] = useState(v.modelo ?? "");
  const [versao, setVersao] = useState(v.versao ?? "");
  const [infoVersao, setInfoVersao] = useState<InfoVersao | null>(null);
  const [motor, setMotor] = useState(v.motorizacao ?? "");
  // Motorização preenchida pela versão pode ser trocada por outra versão; a digitada não.
  const motorAuto = useRef(false);
  const [buscando, iniciarBusca] = useTransition();
  const [consulta, setConsulta] = useState<{ tipo: "erro" | "sucesso" | "info"; texto: string } | null>(null);

  /** Preenche motorização e combustível pelo nome FIPE, sem apagar o que a pessoa digitou. */
  function preencherMotor(nomeModelo: string, ano?: string, info = infoVersao) {
    const campos = form.current?.elements;
    const comb = campos?.namedItem("combustivel") as HTMLSelectElement | null;
    const m = motorizacaoDe(nomeModelo);
    if (m && (!motor || motorAuto.current)) { setMotor(m); motorAuto.current = true; }
    const doAno = ano ? info?.combustivelAno.get(Number(ano)) : null;
    // Sem ano: se todos os anos da versão têm o mesmo combustível, já serve.
    const todos = info ? [...new Set(info.combustivelAno.values())] : [];
    const c = combustivelDe(nomeModelo, doAno ?? (todos.length === 1 ? todos[0] : null));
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
      setMarca(r.dados.marca ?? "");
      setModelo(r.dados.modelo ?? "");
      setVersao("");
      for (const nome of ["ano", "cor"] as const) {
        const campo = campos?.namedItem(nome) as HTMLInputElement | null;
        if (campo && r.dados[nome]) campo.value = r.dados[nome];
      }
      setConsulta(r.aviso
        ? { tipo: "erro", texto: `${r.aviso} Dados preenchidos; confira antes de salvar.` }
        : { tipo: "sucesso", texto: "Dados preenchidos pela placa. Confira antes de salvar." });
      if (r.dados.modelo) preencherMotor(r.dados.modelo);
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
        <CamposMarcaModelo
          marca={marca} modelo={modelo} versao={versao} motorizacao={motor}
          onMarca={setMarca} onModelo={setModelo} onVersao={setVersao}
          onMotorizacao={(m) => { setMotor(m); motorAuto.current = false; }}
          erros={{ marca: e.marca, modelo: e.modelo, versao: e.versao, motorizacao: e.motorizacao }}
          aoEscolherVersao={(nome, info) => {
            setInfoVersao(info);
            const ano = (form.current?.elements.namedItem("ano") as HTMLInputElement | null)?.value;
            preencherMotor(nome, ano, info);
          }}
        />
        <Campo rotulo="Ano" name="ano" inputMode="numeric" maxLength={4} defaultValue={v.ano} erro={e.ano} list="fipe-anos" autoComplete="off"
          onChange={(ev) => { if (versao && ev.currentTarget.value.length === 4) preencherMotor(versao, ev.currentTarget.value); }}
        />
        <datalist id="fipe-anos">{(infoVersao?.anos ?? []).map((a) => <option key={a} value={a} />)}</datalist>
        <Campo rotulo="Cor" name="cor" defaultValue={v.cor} erro={e.cor} />
        <Selecao rotulo="Tipo" name="tipo" defaultValue={v.tipo} erro={e.tipo}>
          {TIPOS_VEICULO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
        </Selecao>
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
