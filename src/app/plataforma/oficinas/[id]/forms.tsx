"use client";
import { useActionState, useState, useTransition } from "react";
import { anotar, bloquearOficina, excluirPagamento, registrarPagamento, salvarLicenca } from "../../actions";
import { Alerta, AreaTexto, Botao, Campo, Selecao } from "@/components/ui";
import { FORMAS_PAGAMENTO, dataBR } from "@/lib/licenca";
import type { EstadoForm } from "@/lib/tipos";

function Retorno({ estado }: { estado: EstadoForm }) {
  if (estado.erro) return <Alerta>{estado.erro}</Alerta>;
  if (estado.sucesso) return <Alerta tipo="sucesso">{estado.sucesso}</Alerta>;
  return null;
}

const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const somarDias = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
};
const somarMeses = (iso: string, meses: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setMonth(d.getMonth() + meses);
  return d.toISOString().slice(0, 10);
};

type PlanoOpcao = { id: string; nome: string; preco_mensal: number; ativo: boolean };

export function FormLicenca({ oficina, planos, plano, ate, emTeste }: {
  oficina: string; planos: PlanoOpcao[]; plano: string | null; ate: string | null; emTeste: boolean;
}) {
  const [estado, acao, pendente] = useActionState(salvarLicenca, {});
  const [data, setData] = useState(ate ?? "");
  const base = () => (data && data > hojeISO() ? data : hojeISO());
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      <Selecao rotulo="Plano" name="plano" defaultValue={plano ?? ""} required>
        <option value="" disabled>Escolha…</option>
        {planos.filter((p) => p.ativo || p.id === plano).map((p) => (
          <option key={p.id} value={p.id}>{p.nome}{p.ativo ? "" : " (inativo)"}</option>
        ))}
      </Selecao>
      <Campo rotulo="Válida até (último dia)" name="ate" type="date" value={data} onChange={(e) => setData(e.target.value)}
        dica={data ? undefined : "Em branco = sem vencimento"} />
      <div className="flex flex-wrap gap-2">
        {[{ r: "+7 dias", d: 7 }, { r: "+15 dias", d: 15 }, { r: "+30 dias", d: 30 }].map((b) => (
          <button key={b.r} type="button" onClick={() => setData(somarDias(base(), b.d))}
            className="botao-3d botao-3d-claro min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-100">{b.r}</button>
        ))}
        <button type="button" onClick={() => setData("")} className="botao-3d botao-3d-claro min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-100">
          Sem vencimento
        </button>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="em_teste" defaultChecked={emTeste} className="size-5" />
        Período de teste (grátis)
      </label>
      <Botao type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Salvar licença"}</Botao>
    </form>
  );
}

export function FormPagamento({ oficina, preco, ate }: { oficina: string; preco: number | null; ate: string | null }) {
  const [estado, acao, pendente] = useActionState(registrarPagamento, {});
  const [meses, setMeses] = useState(1);
  const ontem = somarDias(hojeISO(), -1);
  const prevista = somarMeses(ate && ate > ontem ? ate : ontem, meses);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Valor recebido (R$)" name="valor" inputMode="decimal" required
          defaultValue={preco ? (preco * meses).toFixed(2).replace(".", ",") : ""} key={`v${meses}`} />
        <Selecao rotulo="Cobre" name="meses" value={meses} onChange={(e) => setMeses(Number(e.target.value))}>
          {[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} {m === 1 ? "mês" : "meses"}</option>)}
        </Selecao>
        <Campo rotulo="Pago em" name="pago_em" type="date" defaultValue={hojeISO()} />
        <Selecao rotulo="Forma" name="forma" defaultValue="pix">
          {FORMAS_PAGAMENTO.map((f) => <option key={f.valor} value={f.valor}>{f.rotulo}</option>)}
        </Selecao>
      </div>
      <Campo rotulo="Observação (opcional)" name="observacao" maxLength={300} placeholder="Ex.: Pix de dezembro" />
      <p className="text-sm text-slate-600">A licença passa a valer até <strong>{dataBR(prevista)}</strong>.</p>
      <Botao type="submit" disabled={pendente}>{pendente ? "Registrando…" : "Registrar pagamento"}</Botao>
    </form>
  );
}

export function FormBloqueio({ oficina, bloqueada, motivo }: { oficina: string; bloqueada: boolean; motivo: string | null }) {
  const [estado, acao, pendente] = useActionState(bloquearOficina, {});
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      {bloqueada ? (
        <>
          <p className="text-sm text-slate-700">Bloqueada{motivo ? `: ${motivo}` : "."} A equipe não consegue entrar.</p>
          <Botao type="submit" name="acao" value="desbloquear" variante="secundario" disabled={pendente}>Desbloquear</Botao>
        </>
      ) : (
        <>
          <Campo rotulo="Motivo (a oficina vê)" name="motivo" maxLength={500} placeholder="Ex.: pagamento em atraso" />
          <Botao type="submit" name="acao" value="bloquear" variante="perigo" disabled={pendente}
            onClick={(e) => { if (!confirm("Bloquear esta oficina? Ninguém da equipe consegue entrar até você desbloquear.")) e.preventDefault(); }}>
            Bloquear agora
          </Botao>
        </>
      )}
    </form>
  );
}

export function ExcluirPagamento({ oficina, pagamento }: { oficina: string; pagamento: string }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState("");
  return (
    <span>
      <button type="button" disabled={pendente} className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
        onClick={() => {
          if (!confirm("Excluir este pagamento? Se ele foi o último, a validade volta para a anterior.")) return;
          iniciar(async () => { const r = await excluirPagamento(oficina, pagamento); setErro(r.erro ?? ""); });
        }}>
        Excluir
      </button>
      {erro && <span className="ml-2 text-xs text-red-700">{erro}</span>}
    </span>
  );
}

export function FormNota({ oficina }: { oficina: string }) {
  const [estado, acao, pendente] = useActionState(anotar, {});
  return (
    <form action={acao} className="flex flex-col gap-2" key={estado.sucesso}>
      <Retorno estado={estado} />
      <input type="hidden" name="oficina" value={oficina} />
      <AreaTexto rotulo="Anotação interna (só você vê)" name="nota" maxLength={1000} placeholder="Ex.: combinou pagar dia 10" />
      <Botao type="submit" variante="secundario" disabled={pendente}>Salvar anotação</Botao>
    </form>
  );
}
