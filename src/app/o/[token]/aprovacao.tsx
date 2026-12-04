"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { moeda, totalSelecionado } from "@/lib/orcamento";
import { Alerta, Botao } from "@/components/ui";
import { VisualizacaoOrcamento } from "@/components/orcamento/visualizacao";
import type { OrcamentoPublico } from "./page";

export function Aprovacao({ token, dados }: { token: string; dados: OrcamentoPublico }) {
  const router = useRouter();
  const o = dados.orcamento;
  const [selecionados, setSelecionados] = useState(dados.itens.map(() => true));
  const [nome, setNome] = useState(dados.cliente.nome);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const total = totalSelecionado(dados.itens, selecionados, o.desconto);
  const qtd = selecionados.filter(Boolean).length;

  function responder(aprovados: string[]) {
    setErro(null);
    if (nome.trim().length < 2) return setErro("Informe seu nome para confirmar.");
    iniciar(async () => {
      const { error } = await createClient().rpc("responder_orcamento", {
        p_token: token, p_aprovados: aprovados, p_nome: nome.trim(), p_motivo: motivo.trim() || null,
      });
      if (error) return setErro(error.message);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-700 print:hidden">
        Desmarque o que não quiser fazer agora. Os itens estão separados por prioridade.
      </p>
      <VisualizacaoOrcamento
        itens={dados.itens}
        desconto={o.desconto}
        totais={{ servicos: o.total_servicos, pecas: o.total_pecas, total: o.total, aprovado: qtd === dados.itens.length ? null : total }}
        observacoes={o.observacoes}
        selecionados={selecionados}
        onAlternar={(k) => setSelecionados((s) => s.map((v, j) => (j === k ? !v : v)))}
      />

      <section className="flex flex-col gap-3 rounded-xl border-2 border-green-600 bg-white p-4 shadow-sm print:hidden">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Seu nome</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name"
            className="min-h-11 rounded-lg border border-slate-300 px-3 text-base focus:outline-none focus:ring-2 focus:ring-green-600" />
        </label>
        {erro && <Alerta>{erro}</Alerta>}
        {!recusando ? (
          <>
            <Botao type="button" disabled={enviando || qtd === 0} onClick={() => responder(dados.itens.filter((_, k) => selecionados[k]).map((i) => i.id))}
              className="min-h-14 bg-green-600 text-base hover:bg-green-700">
              {enviando ? "Enviando…" : qtd === dados.itens.length
                ? `Aprovar orçamento · ${moeda(total)}`
                : `Aprovar ${qtd} ${qtd === 1 ? "item" : "itens"} · ${moeda(total)}`}
            </Botao>
            <button type="button" onClick={() => setRecusando(true)} className="text-sm font-medium text-slate-600 underline">
              Não quero fazer nenhum serviço agora
            </button>
          </>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Quer contar o motivo? (opcional)</span>
              <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2}
                className="rounded-lg border border-slate-300 px-3 py-2 text-base" />
            </label>
            <div className="flex flex-wrap gap-2">
              <Botao type="button" variante="perigo" disabled={enviando} onClick={() => responder([])}>
                {enviando ? "Enviando…" : "Recusar orçamento"}
              </Botao>
              <Botao type="button" variante="fantasma" onClick={() => setRecusando(false)}>Voltar</Botao>
            </div>
          </>
        )}
        <p className="text-xs text-slate-500">
          Ao confirmar, registramos seu nome, a data/hora e o endereço de rede da resposta.
        </p>
      </section>
    </div>
  );
}
