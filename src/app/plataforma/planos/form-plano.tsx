"use client";
import { useActionState, useState } from "react";
import { salvarPlano } from "../actions";
import { Alerta, Botao, Campo } from "@/components/ui";
import { MODULOS } from "@/lib/licenca";
import type { Plano } from "../tipos";

const num = (v: number | null | undefined) => (v == null ? "" : String(v));

export function FormPlano({ plano, aoSalvar }: { plano?: Plano; aoSalvar?: () => void }) {
  const [estado, acao, pendente] = useActionState(async (a: Parameters<typeof salvarPlano>[0], f: FormData) => {
    const r = await salvarPlano(a, f);
    if (r.sucesso) aoSalvar?.();
    return r;
  }, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      {estado.erro && <Alerta>{estado.erro}</Alerta>}
      {estado.sucesso && <Alerta tipo="sucesso">{estado.sucesso}</Alerta>}
      {plano && <input type="hidden" name="id" value={plano.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome" name="nome" required maxLength={60} defaultValue={plano?.nome} />
        <Campo rotulo="Preço por mês (R$)" name="preco" inputMode="decimal" defaultValue={plano ? plano.preco_mensal.toFixed(2).replace(".", ",") : ""} placeholder="0,00" />
      </div>
      <Campo rotulo="Descrição (opcional)" name="descricao" maxLength={300} defaultValue={plano?.descricao ?? ""} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo="Usuários ativos" name="max_usuarios" inputMode="numeric" defaultValue={num(plano?.max_usuarios)} dica="Vazio = sem limite" />
        <Campo rotulo="Atendimentos por mês" name="max_atendimentos" inputMode="numeric" defaultValue={num(plano?.max_atendimentos_mes)} dica="Vazio = sem limite" />
        <Campo rotulo="Fotos e vídeos (GB)" name="max_armazenamento_gb" inputMode="decimal"
          defaultValue={plano?.max_armazenamento_mb ? String(Math.round((plano.max_armazenamento_mb / 1024) * 10) / 10).replace(".", ",") : ""} dica="Vazio = sem limite" />
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Módulos incluídos</legend>
        <p className="text-xs text-slate-500">Atendimento, check-list, orçamento, OS, pátio e agenda estão em todos os planos.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {MODULOS.map((m) => (
            <label key={m.valor} className="flex min-h-11 items-start gap-2 rounded-lg border border-slate-200 p-2 text-sm">
              <input type="checkbox" name="modulos" value={m.valor} defaultChecked={plano ? plano.modulos.includes(m.valor) : true} className="mt-0.5 size-5" />
              <span><span className="font-semibold">{m.rotulo}</span><br /><span className="text-xs text-slate-500">{m.descricao}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-4">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={plano?.ativo ?? true} className="size-5" /> Ativo (pode ser escolhido)
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="padrao" defaultChecked={plano?.padrao ?? false} className="size-5" /> Padrão para oficina nova
        </label>
      </div>
      <Botao type="submit" disabled={pendente}>{pendente ? "Salvando…" : plano ? "Salvar plano" : "Criar plano"}</Botao>
    </form>
  );
}

export function EditarPlano({ plano }: { plano: Plano }) {
  const [aberto, setAberto] = useState(false);
  return aberto ? (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <FormPlano plano={plano} aoSalvar={() => setAberto(false)} />
      <button type="button" onClick={() => setAberto(false)} className="mt-2 min-h-10 text-sm font-semibold text-slate-600">Cancelar</button>
    </div>
  ) : (
    <button type="button" onClick={() => setAberto(true)} className="botao-3d botao-3d-claro mt-3 min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100">
      Editar
    </button>
  );
}

export function NovoPlano() {
  const [aberto, setAberto] = useState(false);
  return aberto ? (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="mb-3 font-bold">Novo plano</h2>
      <FormPlano aoSalvar={() => setAberto(false)} />
      <button type="button" onClick={() => setAberto(false)} className="mt-2 min-h-10 text-sm font-semibold text-slate-600">Cancelar</button>
    </div>
  ) : (
    <Botao type="button" onClick={() => setAberto(true)}>+ Novo plano</Botao>
  );
}
