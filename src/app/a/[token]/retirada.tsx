"use client";
import { useState, useTransition } from "react";
import { Alerta } from "@/components/ui";
import { autorizarRetirada, confirmarRecebimento } from "./actions";

const campo = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";
const botao = "inline-flex min-h-11 items-center justify-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-700 disabled:opacity-60";

/** Cliente autoriza outra pessoa a retirar o veículo (ou cancela a autorização). */
export function AutorizarRetirada({ token, autorizado }: { token: string; autorizado: { nome: string; documento: string } | null }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const enviar = (n: string, d: string) => iniciar(async () => {
    setErro(null);
    const r = await autorizarRetirada(token, n, d);
    if (r.erro) return setErro(r.erro);
    setAberto(false); setNome(""); setDocumento("");
  });

  if (autorizado && !aberto) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p>Você autorizou <strong>{autorizado.nome}</strong> (documento {autorizado.documento}) a retirar o veículo. A oficina vai conferir o documento na entrega.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="alvo-toque font-medium text-marca-700 underline" onClick={() => setAberto(true)}>Trocar a pessoa</button>
          <button type="button" disabled={pendente} className="font-medium text-red-700 underline"
            onClick={() => { if (confirm("Cancelar a autorização? Só você poderá retirar o veículo.")) enviar("", ""); }}>
            Cancelar autorização
          </button>
        </div>
        {erro && <Alerta>{erro}</Alerta>}
      </div>
    );
  }
  if (!aberto) {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-slate-700">Outra pessoa vai buscar o carro? Autorize aqui com o nome e o documento dela.</p>
        <div><button type="button" className="alvo-toque font-medium text-marca-700 underline" onClick={() => setAberto(true)}>Autorizar outra pessoa</button></div>
      </div>
    );
  }
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); enviar(nome, documento); }}>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Nome completo de quem vai retirar</span>
        <input className={campo} value={nome} onChange={(e) => setNome(e.target.value)} required minLength={3} maxLength={120} autoComplete="off" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Documento (CPF, RG ou CNH)</span>
        <input className={campo} value={documento} onChange={(e) => setDocumento(e.target.value)} required maxLength={40} autoComplete="off" />
        <span className="text-xs text-slate-500">A pessoa precisa apresentar este documento na oficina.</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pendente} className={botao}>{pendente ? "Enviando…" : "Autorizar"}</button>
        <button type="button" disabled={pendente} className="botao-3d botao-3d-claro min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium" onClick={() => setAberto(false)}>Voltar</button>
      </div>
      {erro && <Alerta>{erro}</Alerta>}
    </form>
  );
}

/** Cliente confirma que recebeu o veículo. */
export function ConfirmarRecebimento({ token, nomeSugerido }: { token: string; nomeSugerido: string }) {
  const [nome, setNome] = useState(nomeSugerido);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => {
      e.preventDefault();
      iniciar(async () => { setErro(null); const r = await confirmarRecebimento(token, nome); if (r.erro) setErro(r.erro); });
    }}>
      <p className="text-sm text-slate-700">Confira o veículo e confirme que recebeu. A data e a hora ficam registradas.</p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Seu nome</span>
        <input className={campo} value={nome} onChange={(e) => setNome(e.target.value)} required minLength={2} maxLength={120} />
      </label>
      <div><button type="submit" disabled={pendente} className={botao}>{pendente ? "Confirmando…" : "Confirmo que recebi o veículo"}</button></div>
      {erro && <Alerta>{erro}</Alerta>}
    </form>
  );
}
