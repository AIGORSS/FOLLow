"use client";
import { useActionState, useState } from "react";
import { NOMES_DIAS_SEMANA } from "@/lib/agenda";
import { Alerta, AreaTexto, BotaoLink, Campo, Selecao } from "@/components/ui";
import { BotaoEnviar } from "@/components/botao-enviar";
import { CopiarLink } from "@/components/copiar-link";
import { salvarAgendaOnline } from "./actions";

const INTERVALOS = [15, 20, 30, 45, 60, 90, 120];

export function FormAgendaOnline({
  inicial, origem, salvoLigado, linkSalvo,
}: { inicial: Record<string, string>; origem: string; salvoLigado: boolean; linkSalvo: string | null }) {
  const [estado, acao] = useActionState(salvarAgendaOnline, { valores: inicial });
  const v = estado.valores ?? inicial;
  const e = estado.campos ?? {};
  const [ligado, setLigado] = useState(v.agenda_online === "on");
  const [dias, setDias] = useState(() => new Set((v.agenda_dias ?? "").split(",").filter(Boolean).map(Number)));
  const [link, setLink] = useState(v.agenda_link ?? "");

  // Depois de salvar, o link publicado é o que está no banco.
  const publicado = estado.sucesso ? (v.agenda_online === "on" ? v.agenda_link : null) : (salvoLigado ? linkSalvo : null);
  const url = publicado ? `${origem}/agendar/${publicado}` : null;

  function alternarDia(d: number) {
    setDias((atual) => {
      const novo = new Set(atual);
      if (novo.has(d)) novo.delete(d); else novo.add(d);
      return novo;
    });
  }

  return (
    <form action={acao} className="flex flex-col gap-5">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}

      {url && (
        <div className="flex flex-col gap-3 rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="text-sm text-green-900">Link para os clientes (coloque no Instagram, no Google e na mensagem do WhatsApp):</p>
          <p className="break-all font-mono text-sm font-semibold">{url}</p>
          <div className="flex flex-wrap gap-2">
            <CopiarLink link={url} titulo="Agende seu horário" />
            <BotaoLink href={url} target="_blank" variante="secundario">Ver a página</BotaoLink>
          </div>
        </div>
      )}

      <label className="flex items-start gap-3">
        <input type="checkbox" name="agenda_online" checked={ligado} onChange={(ev) => setLigado(ev.target.checked)} className="mt-1 h-5 w-5 accent-marca-600" />
        <span>
          <span className="font-semibold">Receber pedidos de horário pela internet</span>
          <span className="block text-sm text-slate-600">
            O pedido aparece na Agenda e no Painel como &quot;aguardando resposta&quot;. Quem aceita ou recusa é a oficina.
            O mesmo WhatsApp ou a mesma placa não consegue pedir dois horários no mesmo dia.
          </span>
        </span>
      </label>

      <Campo
        rotulo="Endereço da sua página"
        name="agenda_link"
        value={link}
        onChange={(ev) => setLink(ev.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
        erro={e.agenda_link}
        dica={`${origem}/agendar/${link || "…"} · letras minúsculas, números e hífen`}
        maxLength={40}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-slate-700">Dias de atendimento</legend>
        <input type="hidden" name="agenda_dias" value={[...dias].sort().join(",")} />
        <div className="flex flex-wrap gap-2">
          {NOMES_DIAS_SEMANA.map((nome, d) => (
            <button key={nome} type="button" aria-pressed={dias.has(d)} onClick={() => alternarDia(d)}
              className={`min-h-11 min-w-14 rounded-lg border px-3 text-sm font-semibold ${dias.has(d) ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white hover:bg-slate-50"}`}>
              {nome}
            </button>
          ))}
        </div>
        {e.agenda_dias && <p className="text-sm text-red-700">{e.agenda_dias}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Campo rotulo="Abre às" name="agenda_abre" type="time" required defaultValue={v.agenda_abre} erro={e.agenda_abre} />
        <Campo rotulo="Último horário termina às" name="agenda_fecha" type="time" required defaultValue={v.agenda_fecha} erro={e.agenda_fecha} />
        <Campo rotulo="Sábado termina às (opcional)" name="agenda_sabado_fecha" type="time" defaultValue={v.agenda_sabado_fecha} erro={e.agenda_sabado_fecha} />
        <Campo rotulo="Pausa do almoço: início" name="agenda_pausa_inicio" type="time" defaultValue={v.agenda_pausa_inicio} erro={e.agenda_pausa_inicio} />
        <Campo rotulo="Pausa do almoço: fim" name="agenda_pausa_fim" type="time" defaultValue={v.agenda_pausa_fim} erro={e.agenda_pausa_fim} />
        <Selecao rotulo="Duração de cada horário" name="agenda_intervalo_min" defaultValue={v.agenda_intervalo_min} erro={e.agenda_intervalo_min}>
          {INTERVALOS.map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`.replace(".5", ",5")}</option>)}
        </Selecao>
        <Campo rotulo="Carros por horário" name="agenda_vagas" type="number" min={1} max={20} defaultValue={v.agenda_vagas} erro={e.agenda_vagas}
          dica="Quantos clientes podem pedir o mesmo horário" />
        <Campo rotulo="Antecedência mínima (horas)" name="agenda_antecedencia_horas" type="number" min={0} max={168} defaultValue={v.agenda_antecedencia_horas} erro={e.agenda_antecedencia_horas} />
        <Campo rotulo="Mostrar os próximos (dias)" name="agenda_janela_dias" type="number" min={1} max={90} defaultValue={v.agenda_janela_dias} erro={e.agenda_janela_dias} />
      </div>

      <AreaTexto rotulo="Tipos de atendimento (um por linha)" name="agenda_tipos" rows={4} defaultValue={v.agenda_tipos} erro={e.agenda_tipos}
        dica="Ex.: Avaliação / orçamento, Revisão, Vistoria, Troca de óleo. Até 8 tipos." />
      <AreaTexto rotulo="Aviso na página (opcional)" name="agenda_aviso" rows={2} maxLength={300} defaultValue={v.agenda_aviso} erro={e.agenda_aviso}
        dica="Ex.: Chegue 10 minutos antes. Avaliação gratuita." />

      <p className="text-sm text-slate-600">
        Marcações feitas pelo balcão também ocupam as vagas. Os pedidos não respondidos até o horário são encerrados sozinhos.
      </p>
      <div><BotaoEnviar>Salvar</BotaoEnviar></div>
    </form>
  );
}
