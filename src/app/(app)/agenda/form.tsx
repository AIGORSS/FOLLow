"use client";
import { useActionState, useState, useTransition } from "react";
import { procurarPlaca } from "../atendimentos/actions";
import { salvarAgendamento } from "./actions";
import { AreaTexto, Alerta, Botao, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { formatarTelefone, normalizarPlaca, validarPlaca } from "@/lib/validacao";

export type ValoresAgendamento = {
  id?: string; nome?: string; telefone?: string; placa?: string; veiculo_descricao?: string; servico?: string;
  observacoes?: string; data: string; hora?: string; duracao_min?: string; mecanico_id?: string;
  cliente_id?: string; veiculo_id?: string;
};

const DURACOES = [
  { v: "30", r: "30 min" }, { v: "60", r: "1 hora" }, { v: "90", r: "1h30" }, { v: "120", r: "2 horas" },
  { v: "180", r: "3 horas" }, { v: "240", r: "4 horas" }, { v: "480", r: "Dia inteiro" },
];

export function FormAgendamento({ inicial, mecanicos }: { inicial: ValoresAgendamento; mecanicos: { id: string; nome: string }[] }) {
  const [estado, acao] = useActionState(salvarAgendamento, {});
  const v = { ...inicial, ...(estado.valores ?? {}) } as ValoresAgendamento;
  const e = estado.campos ?? {};
  const [placa, setPlaca] = useState(v.placa ?? "");
  const [cad, setCad] = useState({
    cliente_id: v.cliente_id ?? "", veiculo_id: v.veiculo_id ?? "",
    nome: v.nome ?? "", telefone: v.telefone ? formatarTelefone(v.telefone) : "", veiculo_descricao: v.veiculo_descricao ?? "",
  });
  const [info, setInfo] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();

  function buscar(valor: string) {
    const p = normalizarPlaca(valor);
    if (!validarPlaca(p)) return;
    iniciar(async () => {
      const r = await procurarPlaca(p);
      if (r.veiculo) {
        setCad({
          cliente_id: "", veiculo_id: r.veiculo.id, nome: r.veiculo.cliente,
          telefone: formatarTelefone(r.veiculo.telefone), veiculo_descricao: r.veiculo.descricao,
        });
        setInfo(`Carro já cadastrado: ${r.veiculo.cliente}${r.veiculo.descricao ? ` · ${r.veiculo.descricao}` : ""}`);
      } else {
        setCad((c) => ({ ...c, veiculo_id: "", cliente_id: "" }));
        setInfo("Placa nova: preencha nome e telefone. O cadastro é feito quando o carro chegar.");
      }
    });
  }

  return (
    <form action={acao} className="flex flex-col gap-5">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <input type="hidden" name="veiculo_id" value={cad.veiculo_id} />
      <input type="hidden" name="cliente_id" value={cad.cliente_id} />

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-slate-700">Quando</legend>
        <Campo rotulo="Data" name="data" type="date" required defaultValue={v.data} erro={e.data} />
        <Campo rotulo="Horário" name="hora" type="time" required step={900} defaultValue={v.hora ?? "08:00"} erro={e.hora} />
        <Selecao rotulo="Duração prevista" name="duracao_min" defaultValue={v.duracao_min ?? "60"} erro={e.duracao_min}>
          {DURACOES.map((d) => <option key={d.v} value={d.v}>{d.r}</option>)}
        </Selecao>
        <Selecao rotulo="Mecânico (opcional)" name="mecanico_id" defaultValue={v.mecanico_id ?? ""} erro={e.mecanico_id}>
          <option value="">A definir</option>
          {mecanicos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </Selecao>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-slate-700">Cliente e veículo</legend>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="placa" className="text-sm font-medium text-slate-700">Placa (opcional)</label>
          <div className="flex gap-2">
            <input
              id="placa" name="placa" value={placa} maxLength={8} autoComplete="off" autoCapitalize="characters" placeholder="ABC1D23"
              onChange={(ev) => {
                const novo = ev.target.value.toUpperCase();
                setPlaca(novo); setInfo(null);
                if (cad.veiculo_id) setCad((c) => ({ ...c, veiculo_id: "" }));
                if (normalizarPlaca(novo).length === 7) buscar(novo);
              }}
              aria-invalid={e.placa ? true : undefined}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-lg uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-marca-500"
            />
            <Botao type="button" variante="secundario" disabled={buscando} onClick={() => buscar(placa)}>{buscando ? "Buscando…" : "Buscar"}</Botao>
          </div>
          {e.placa && <p className="text-sm text-red-700">{e.placa}</p>}
          {info && <p className={`text-sm ${cad.veiculo_id ? "text-green-700" : "text-slate-600"}`}>{info}</p>}
        </div>
        <Campo rotulo="Nome do cliente" name="nome" required value={cad.nome} onChange={(ev) => setCad({ ...cad, nome: ev.target.value })} erro={e.nome} />
        <Campo rotulo="Telefone (WhatsApp)" name="telefone" inputMode="tel" placeholder="(11) 98888-7777"
          value={cad.telefone} onChange={(ev) => setCad({ ...cad, telefone: ev.target.value })} erro={e.telefone} />
        <Campo rotulo="Veículo" name="veiculo_descricao" placeholder="Ex.: Fiat Argo prata" className="sm:col-span-2"
          value={cad.veiculo_descricao} onChange={(ev) => setCad({ ...cad, veiculo_descricao: ev.target.value })} erro={e.veiculo_descricao} />
      </fieldset>

      <Campo rotulo="Serviço" name="servico" required defaultValue={v.servico} erro={e.servico} placeholder="Ex.: revisão 20 mil km, troca de pastilhas…" />
      <AreaTexto rotulo="Observações (opcional)" name="observacoes" rows={2} defaultValue={v.observacoes} erro={e.observacoes} />

      <div className="flex justify-end">
        <BotaoEnviar pendente="Salvando…">{v.id ? "Salvar alterações" : "Marcar horário"}</BotaoEnviar>
      </div>
    </form>
  );
}
