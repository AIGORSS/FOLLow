"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { entregarAvisos } from "@/app/push-actions";
import { moeda, totalItem, totalSelecionado } from "@/lib/orcamento";
import { Alerta, Botao } from "@/components/ui";
import { VisualizacaoOrcamento } from "@/components/orcamento/visualizacao";
import type { OrcamentoPublico } from "./page";

export function Aprovacao({ token, dados }: { token: string; dados: OrcamentoPublico }) {
  const router = useRouter();
  const o = dados.orcamento;
  const [selecionados, setSelecionados] = useState(dados.itens.map(() => true));
  // "Lembrar depois": por padrão, todo item que o cliente deixar de fora.
  const [esquecer, setEsquecer] = useState<Set<string>>(() => new Set());
  const [nome, setNome] = useState(dados.cliente.nome);
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const total = totalSelecionado(dados.itens, selecionados, o.desconto);
  const qtd = selecionados.filter(Boolean).length;
  const confirmacao = useRef<HTMLElement>(null);
  // Quando o quadro de confirmação já está na tela, a barra fixa some (senão ficam dois "Aprovar" juntos).
  const [confirmacaoVisivel, setConfirmacaoVisivel] = useState(false);
  useEffect(() => {
    const el = confirmacao.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(([e]) => setConfirmacaoVisivel(e.isIntersecting), { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const somaPrioridade = (ps: string[]) =>
    dados.itens.reduce((s, i) => s + (ps.includes(i.prioridade) ? totalItem(i) : 0), 0);
  const agora = somaPrioridade(["urgente", "recomendado"]);
  const depois = somaPrioridade(["pode_esperar"]);
  const aprovar = () => {
    if (nome.trim().length < 2) {
      confirmacao.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return setErro("Informe seu nome para confirmar.");
    }
    responder(dados.itens.filter((_, k) => selecionados[k]).map((i) => i.id));
  };
  const rotuloAprovar = enviando ? "Enviando…" : qtd === dados.itens.length
    ? `Aprovar · ${moeda(total)}`
    : `Aprovar ${qtd} ${qtd === 1 ? "item" : "itens"} · ${moeda(total)}`;

  function responder(aprovados: string[]) {
    setErro(null);
    if (nome.trim().length < 2) return setErro("Informe seu nome para confirmar.");
    iniciar(async () => {
      const lembrar = dados.itens.filter((i) => !aprovados.includes(i.id) && !esquecer.has(i.id)).map((i) => i.id);
      const { error } = await createClient().rpc("responder_orcamento", {
        p_token: token, p_aprovados: aprovados, p_nome: nome.trim(), p_motivo: motivo.trim() || null, p_lembrar: lembrar,
      });
      if (error) return setErro(error.message);
      void entregarAvisos().catch(() => {}); // avisa a oficina no celular
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Resumo do orçamento" className="painel p-4 print:hidden">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total do orçamento</p>
        <p className="text-3xl font-bold tabular-nums">{moeda(o.total)}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-lg bg-red-50 px-3 py-2">
            <p className="text-xs font-semibold text-red-800">Fazer agora</p>
            <p className="font-semibold tabular-nums">{moeda(agora)}</p>
            <p className="text-xs text-slate-500">urgente e recomendado</p>
          </div>
          <div className="rounded-lg bg-slate-100 px-3 py-2">
            <p className="text-xs font-semibold text-slate-700">Pode esperar</p>
            <p className="font-semibold tabular-nums">{moeda(depois)}</p>
            <p className="text-xs text-slate-500">próxima visita</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-600">
          Desmarque o que não quiser fazer agora. O valor para aprovar é atualizado na hora.
        </p>
      </section>
      <VisualizacaoOrcamento
        itens={dados.itens}
        desconto={o.desconto}
        totais={{ servicos: o.total_servicos, pecas: o.total_pecas, total: o.total, aprovado: qtd === dados.itens.length ? null : total }}
        observacoes={o.observacoes}
        selecionados={selecionados}
        onAlternar={(k) => setSelecionados((s) => s.map((v, j) => (j === k ? !v : v)))}
      />

      {(recusando || qtd < dados.itens.length) && (
        <section aria-label="Lembrar depois" className="painel p-4 print:hidden">
          <h2 className="font-semibold">Quer que a gente lembre depois?</h2>
          <p className="mb-2 text-sm text-slate-600">Avisamos pelo WhatsApp quando for um bom momento para fazer o que ficou de fora.</p>
          <ul className="flex flex-col gap-1">
            {dados.itens.filter((_, k) => recusando || !selecionados[k]).map((i) => (
              <li key={i.id}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input type="checkbox" className="h-5 w-5 shrink-0 accent-green-600" checked={!esquecer.has(i.id)}
                    onChange={() => setEsquecer((s) => { const n = new Set(s); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n; })} />
                  <span>Lembrar: {i.descricao}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section ref={confirmacao} className="flex flex-col gap-3 rounded-xl border-2 border-green-600 bg-white p-4 shadow-sm print:hidden">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Seu nome</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name"
            className="min-h-11 rounded-lg border border-slate-300 px-3 text-base focus:outline-none focus:ring-2 focus:ring-green-600" />
        </label>
        {erro && <Alerta>{erro}</Alerta>}
        {!recusando ? (
          <>
            <Botao type="button" disabled={enviando || qtd === 0} onClick={aprovar}
              className="min-h-14 bg-green-600 text-base hover:bg-green-700">
              {rotuloAprovar}
            </Botao>
            <button type="button" onClick={() => setRecusando(true)} className="min-h-11 text-sm font-medium text-slate-600 underline">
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

      {/* No celular, o botão de aprovar fica sempre à mão no rodapé. */}
      {!recusando && !confirmacaoVisivel && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgb(0_0_0/0.06)] backdrop-blur sm:hidden print:hidden">
          <Botao type="button" disabled={enviando || qtd === 0} onClick={aprovar} className="min-h-12 w-full bg-green-600 text-base hover:bg-green-700">
            {qtd === 0 ? "Marque ao menos um item" : rotuloAprovar}
          </Botao>
        </div>
      )}
    </div>
  );
}
