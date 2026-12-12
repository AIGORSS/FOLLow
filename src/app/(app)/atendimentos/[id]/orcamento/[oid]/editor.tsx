"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  PRIORIDADES, centavos, lerDecimal, mensagemCotacao, moeda, numeroParaTexto, precoComMargem, totaisOrcamento,
  totalItem, type Cotacao, type DadosOrcamento, type ItemOrcamento, type TipoItem,
} from "@/lib/orcamento";
import { Alerta, Botao } from "@/components/ui";
import { enviarOrcamento, excluirOrcamento, salvarOrcamento } from "../../../orcamento-actions";

export type ServicoCatalogo = { id: string; nome: string; valor: number };
export type PecaCatalogo = { id: string; descricao: string; codigo: string | null; marca: string | null; custo: number; preco_venda: number | null };
export type Fornecedor = { id: string; nome: string; telefone: string | null; prazo_medio_dias: number | null };

type ItemLocal = ItemOrcamento & { _k: string };
type StatusSalvar = "salvo" | "pendente" | "salvando" | "erro";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const chave = () => Math.random().toString(36).slice(2);
const inputBase = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:outline-none focus:ring-2 focus:ring-marca-500 sm:text-sm";
const semAcento = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Campo numérico em formato brasileiro, que não "pula" enquanto se digita. */
function CampoNumero({
  rotulo, valor, onValor, casas = 2, prefixo, className, ...props
}: {
  rotulo: string;
  valor: number | null;
  onValor: (v: number | null) => void;
  casas?: number | "auto";
  prefixo?: string;
  className?: string;
} & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const formatar = (v: number | null) =>
    v == null ? "" : numeroParaTexto(v, casas === "auto" ? (Number.isInteger(v) ? 0 : 2) : casas);
  const [texto, setTexto] = useState(formatar(valor));
  const [foco, setFoco] = useState(false);
  return (
    <label className={cx("flex flex-col gap-1", className)}>
      <span className="text-xs font-medium text-slate-600">{rotulo}</span>
      <span className="relative">
        {prefixo && <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">{prefixo}</span>}
        <input
          inputMode="decimal"
          aria-label={rotulo}
          value={foco ? texto : formatar(valor)}
          onFocus={(e) => { setTexto(formatar(valor)); setFoco(true); requestAnimationFrame(() => e.target.select()); }}
          onBlur={() => setFoco(false)}
          onChange={(e) => { setTexto(e.target.value); onValor(lerDecimal(e.target.value)); }}
          className={cx(inputBase, "tabular-nums", prefixo && "pl-9")}
          {...props}
        />
      </span>
    </label>
  );
}

/** Busca no catálogo + item avulso. */
function SeletorItem({
  tipo, servicos, pecas, onEscolher, onFechar,
}: {
  tipo: TipoItem;
  servicos: ServicoCatalogo[];
  pecas: PecaCatalogo[];
  onEscolher: (escolha: { servico?: ServicoCatalogo; peca?: PecaCatalogo; avulso?: string }) => void;
  onFechar: () => void;
}) {
  const [busca, setBusca] = useState("");
  const termo = semAcento(busca.trim());
  const opcoes = tipo === "servico"
    ? servicos.filter((s) => !termo || semAcento(s.nome).includes(termo)).slice(0, 8)
        .map((s) => ({ k: s.id, titulo: s.nome, detalhe: moeda(s.valor), escolher: () => onEscolher({ servico: s }) }))
    : pecas.filter((p) => !termo || semAcento(`${p.descricao} ${p.codigo ?? ""} ${p.marca ?? ""}`).includes(termo)).slice(0, 8)
        .map((p) => ({ k: p.id, titulo: p.descricao, detalhe: [p.codigo, p.marca].filter(Boolean).join(" · "), escolher: () => onEscolher({ peca: p }) }));
  const nome = tipo === "servico" ? "serviço" : "peça";

  return (
    <div className="rounded-xl border-2 border-marca-500 bg-white p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-semibold">Adicionar {nome}</p>
        <button type="button" onClick={onFechar} className="rounded px-2 py-1 text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
      </div>
      <input
        autoFocus
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (opcoes.length === 1) opcoes[0].escolher();
            else if (busca.trim()) onEscolher({ avulso: busca.trim() });
          }
          if (e.key === "Escape") onFechar();
        }}
        placeholder={`Buscar no catálogo ou digitar ${nome} avulso`}
        aria-label={`Buscar ${nome}`}
        className={inputBase}
      />
      <ul className="mt-2 flex max-h-72 flex-col overflow-y-auto">
        {opcoes.map((o) => (
          <li key={o.k}>
            <button type="button" onClick={o.escolher} className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-100">
              <span className="min-w-0 truncate text-sm font-medium">{o.titulo}</span>
              <span className="shrink-0 text-xs text-slate-500">{o.detalhe}</span>
            </button>
          </li>
        ))}
        {busca.trim() && (
          <li>
            <button type="button" onClick={() => onEscolher({ avulso: busca.trim() })}
              className="w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-marca-700 hover:bg-marca-50">
              + Adicionar “{busca.trim()}” como {nome} avulso
            </button>
          </li>
        )}
        {!busca.trim() && opcoes.length === 0 && (
          <li className="px-3 py-2 text-sm text-slate-500">Catálogo vazio. Digite o nome para adicionar um item avulso.</li>
        )}
      </ul>
    </div>
  );
}

function Cotacoes({
  item, fornecedores, margem, veiculo, oficina, onAlterar,
}: {
  item: ItemLocal;
  fornecedores: Fornecedor[];
  margem: number;
  veiculo: string;
  oficina: string;
  onAlterar: (parcial: Partial<ItemOrcamento>) => void;
}) {
  const [aberto, setAberto] = useState(item.cotacoes.length > 0);
  const nomeFornecedor = (id: string) => fornecedores.find((f) => f.id === id);
  const setCotacoes = (cotacoes: Cotacao[]) => onAlterar({ cotacoes });
  const melhor = item.cotacoes.length > 1
    ? item.cotacoes.reduce((m, c, k) => (c.preco > 0 && (m < 0 || c.preco < item.cotacoes[m].preco) ? k : m), -1)
    : -1;

  function escolher(k: number) {
    const c = item.cotacoes[k];
    onAlterar({
      cotacoes: item.cotacoes.map((x, j) => ({ ...x, escolhida: j === k })),
      custo_unitario: c.preco,
      preco_unitario: precoComMargem(c.preco, margem),
      fornecedor_id: c.fornecedor_id,
      prazo_dias: c.prazo_dias,
      desconto: Math.min(item.desconto, centavos(item.quantidade * precoComMargem(c.preco, margem))),
    });
  }

  if (!aberto) {
    return (
      <button type="button" onClick={() => setAberto(true)} className="self-start text-sm font-medium text-marca-700 hover:underline">
        Cotar com fornecedores
      </button>
    );
  }
  const livres = fornecedores.filter((f) => !item.cotacoes.some((c) => c.fornecedor_id === f.id));

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="mb-2 text-sm font-semibold">Cotações</p>
      {fornecedores.length === 0 && (
        <p className="text-sm text-slate-600">Cadastre fornecedores em Ajustes → Fornecedores para registrar cotações.</p>
      )}
      <ul className="flex flex-col gap-2">
        {item.cotacoes.map((c, k) => {
          const f = nomeFornecedor(c.fornecedor_id);
          const tel = f?.telefone ? (f.telefone.length <= 11 ? `55${f.telefone}` : f.telefone) : null;
          return (
            <li key={`${c.fornecedor_id}-${k}`} className={cx("rounded-lg border bg-white p-2", c.escolhida ? "border-green-500" : "border-slate-200")}>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-40 flex-1 flex-col gap-1">
                  <span className="text-xs font-medium text-slate-600">Fornecedor</span>
                  <select
                    value={c.fornecedor_id}
                    onChange={(e) => setCotacoes(item.cotacoes.map((x, j) => (j === k ? { ...x, fornecedor_id: e.target.value } : x)))}
                    className={inputBase}
                  >
                    {[f, ...livres].filter(Boolean).map((o) => <option key={o!.id} value={o!.id}>{o!.nome}</option>)}
                  </select>
                </label>
                <CampoNumero rotulo="Preço un." prefixo="R$" valor={c.preco} className="w-32"
                  onValor={(v) => setCotacoes(item.cotacoes.map((x, j) => (j === k ? { ...x, preco: v ?? 0 } : x)))} />
                <CampoNumero rotulo="Prazo (dias)" casas={0} valor={c.prazo_dias} className="w-24"
                  onValor={(v) => setCotacoes(item.cotacoes.map((x, j) => (j === k ? { ...x, prazo_dias: v == null ? null : Math.round(v) } : x)))} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {c.escolhida ? (
                  <span className="text-sm font-semibold text-green-700">✓ Escolhida</span>
                ) : (
                  <button type="button" onClick={() => escolher(k)} disabled={c.preco <= 0}
                    className="rounded-md border border-green-600 px-2.5 py-1 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-40">
                    Escolher
                  </button>
                )}
                {k === melhor && <span className="text-xs font-medium text-green-700">menor preço</span>}
                {tel && (
                  <a target="_blank" rel="noopener noreferrer"
                    href={`https://wa.me/${tel}?text=${encodeURIComponent(mensagemCotacao(item, veiculo, oficina))}`}
                    className="rounded-md px-2.5 py-1 text-sm font-medium text-green-700 hover:bg-green-50">
                    Pedir pelo WhatsApp
                  </a>
                )}
                <button type="button" onClick={() => setCotacoes(item.cotacoes.filter((_, j) => j !== k))}
                  className="ml-auto rounded-md px-2.5 py-1 text-sm text-red-700 hover:bg-red-50">
                  Remover
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {livres.length > 0 && (
        <button
          type="button"
          onClick={() => setCotacoes([...item.cotacoes, { fornecedor_id: livres[0].id, preco: 0, prazo_dias: livres[0].prazo_medio_dias, escolhida: false }])}
          className="mt-2 text-sm font-medium text-marca-700 hover:underline"
        >
          + Adicionar cotação
        </button>
      )}
    </div>
  );
}

export function EditorOrcamento({
  orcamentoId, atendimentoId, inicial, margem, servicos, pecas, fornecedores, veiculo, oficina,
}: {
  orcamentoId: string;
  atendimentoId: string;
  inicial: DadosOrcamento;
  margem: number;
  servicos: ServicoCatalogo[];
  pecas: PecaCatalogo[];
  fornecedores: Fornecedor[];
  veiculo: string;
  oficina: string;
}) {
  const [dados, setDados] = useState<Omit<DadosOrcamento, "itens"> & { itens: ItemLocal[] }>({
    ...inicial,
    itens: inicial.itens.map((i) => ({ ...i, _k: chave() })),
  });
  const [status, setStatus] = useState<StatusSalvar>("salvo");
  const [erro, setErro] = useState<string | null>(null);
  const [seletor, setSeletor] = useState<TipoItem | null>(null);
  const [enviando, iniciarEnvio] = useTransition();
  const primeiraRender = useRef(true);
  const bloqueado = useRef(false);

  useEffect(() => {
    if (primeiraRender.current) { primeiraRender.current = false; return; }
    if (bloqueado.current) return;
    setStatus("pendente");
    const t = setTimeout(async () => {
      if (bloqueado.current) return;
      setStatus("salvando");
      const r = await salvarOrcamento(orcamentoId, dados);
      setStatus(r.erro ? "erro" : "salvo");
      setErro(r.erro ?? null);
    }, 1000);
    return () => clearTimeout(t);
  }, [dados, orcamentoId]);

  const totais = useMemo(() => totaisOrcamento(dados.itens, dados.desconto), [dados.itens, dados.desconto]);
  const lucroPecas = useMemo(
    () => centavos(dados.itens.reduce((s, i) => s + (i.tipo === "peca" && i.custo_unitario != null ? totalItem(i) - i.quantidade * i.custo_unitario : 0), 0)),
    [dados.itens],
  );

  const alterarItem = (k: string, parcial: Partial<ItemOrcamento>) =>
    setDados((d) => ({ ...d, itens: d.itens.map((i) => (i._k === k ? { ...i, ...parcial } : i)) }));
  const removerItem = (k: string) => setDados((d) => ({ ...d, itens: d.itens.filter((i) => i._k !== k) }));
  const moverItem = (k: string, delta: number) =>
    setDados((d) => {
      const i = d.itens.findIndex((x) => x._k === k);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= d.itens.length) return d;
      const itens = [...d.itens];
      [itens[i], itens[j]] = [itens[j], itens[i]];
      return { ...d, itens };
    });

  function adicionar(tipo: TipoItem, escolha: { servico?: ServicoCatalogo; peca?: PecaCatalogo; avulso?: string }) {
    const base: ItemLocal = {
      _k: chave(), tipo, descricao: escolha.avulso ?? "", servico_id: null, peca_id: null, quantidade: 1,
      custo_unitario: null, preco_unitario: 0, desconto: 0, prioridade: "recomendado", fornecedor_id: null,
      prazo_dias: null, cotacoes: [],
    };
    if (escolha.servico) Object.assign(base, { descricao: escolha.servico.nome, servico_id: escolha.servico.id, preco_unitario: escolha.servico.valor });
    if (escolha.peca) {
      const p = escolha.peca;
      Object.assign(base, {
        descricao: p.descricao, peca_id: p.id, custo_unitario: p.custo,
        preco_unitario: p.preco_venda ?? precoComMargem(p.custo, margem),
      });
    }
    setDados((d) => ({ ...d, itens: [...d.itens, base] }));
    setSeletor(null);
  }

  function enviar() {
    setErro(null);
    if (!dados.itens.length) return setErro("Inclua pelo menos um item antes de enviar.");
    if (dados.itens.some((i) => i.preco_unitario <= 0) &&
        !confirm("Há itens com valor zero. Enviar mesmo assim?")) return;
    if (!confirm("Enviar o orçamento? Depois de enviado ele não pode mais ser editado (você poderá criar uma nova versão).")) return;
    bloqueado.current = true;
    iniciarEnvio(async () => {
      const r = await enviarOrcamento(orcamentoId, atendimentoId, dados);
      if (r?.erro) { setErro(r.erro); bloqueado.current = false; }
    });
  }

  function excluir() {
    if (!confirm("Excluir este rascunho de orçamento?")) return;
    bloqueado.current = true;
    iniciarEnvio(async () => {
      const r = await excluirOrcamento(orcamentoId, atendimentoId);
      if (r?.erro) { setErro(r.erro); bloqueado.current = false; }
    });
  }

  const textoStatus = { salvo: "Salvo", pendente: "Alterações não salvas", salvando: "Salvando…", erro: "Não salvo" }[status];

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-[57px] z-10 -mx-4 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/95 px-4 py-2 text-sm backdrop-blur md:top-0 md:mx-0 md:rounded-lg md:border">
        <span className="font-semibold tabular-nums">Total {moeda(totais.total)}</span>
        <span aria-live="polite" className={cx("font-medium", status === "erro" ? "text-red-700" : status === "salvo" ? "text-green-700" : "text-slate-500")}>
          {textoStatus}
        </span>
      </div>

      {erro && <Alerta>{erro}</Alerta>}

      {dados.itens.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
          Adicione os serviços (mão de obra) e as peças necessárias.
        </div>
      )}

      <ol className="flex flex-col gap-3">
        {dados.itens.map((item, n) => (
          <li key={item._k} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex items-start gap-2">
              <span className={cx("mt-2.5 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase",
                item.tipo === "servico" ? "bg-sky-100 text-sky-800" : "bg-violet-100 text-violet-800")}>
                {item.tipo === "servico" ? "Serviço" : "Peça"}
              </span>
              <input
                value={item.descricao}
                onChange={(e) => alterarItem(item._k, { descricao: e.target.value })}
                aria-label={`Descrição do item ${n + 1}`}
                className={cx(inputBase, "font-medium", !item.descricao.trim() && "border-red-400")}
              />
              <div className="flex shrink-0 flex-col">
                <button type="button" onClick={() => moverItem(item._k, -1)} disabled={n === 0} aria-label="Mover para cima"
                  className="rounded px-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30">▲</button>
                <button type="button" onClick={() => moverItem(item._k, 1)} disabled={n === dados.itens.length - 1} aria-label="Mover para baixo"
                  className="rounded px-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30">▼</button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <CampoNumero rotulo="Quantidade" casas="auto" valor={item.quantidade}
                onValor={(v) => alterarItem(item._k, { quantidade: v && v > 0 ? v : 1 })} />
              <CampoNumero rotulo="Preço unitário" prefixo="R$" valor={item.preco_unitario}
                onValor={(v) => alterarItem(item._k, { preco_unitario: v ?? 0 })} />
              <CampoNumero rotulo="Desconto" prefixo="R$" valor={item.desconto}
                onValor={(v) => alterarItem(item._k, { desconto: v ?? 0 })} />
              <div className="flex flex-col justify-end gap-1 text-right">
                <span className="text-xs font-medium text-slate-600">Total do item</span>
                <span className={cx("min-h-11 py-2.5 text-lg font-bold tabular-nums", totalItem(item) < 0 && "text-red-700")}>
                  {moeda(totalItem(item))}
                </span>
              </div>
            </div>

            {item.tipo === "peca" && (
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <CampoNumero rotulo="Custo unitário" prefixo="R$" valor={item.custo_unitario} className="w-40"
                  onValor={(v) => alterarItem(item._k, { custo_unitario: v })} />
                <button
                  type="button"
                  disabled={item.custo_unitario == null}
                  onClick={() => alterarItem(item._k, { preco_unitario: precoComMargem(item.custo_unitario ?? 0, margem) })}
                  className="botao-3d botao-3d-claro min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-40"
                >
                  Aplicar margem de {numeroParaTexto(margem, 0)}%
                </button>
                {item.fornecedor_id && (
                  <span className="pb-3 text-xs text-slate-600">
                    {fornecedores.find((f) => f.id === item.fornecedor_id)?.nome ?? "Fornecedor"}
                    {item.prazo_dias != null && ` · ${item.prazo_dias} dia(s)`}
                  </span>
                )}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="grid flex-1 grid-cols-3 gap-1.5" role="group" aria-label={`Prioridade do item ${n + 1}`}>
                {PRIORIDADES.map((p) => (
                  <button
                    key={p.valor}
                    type="button"
                    aria-pressed={item.prioridade === p.valor}
                    onClick={() => alterarItem(item._k, { prioridade: p.valor })}
                    className={cx(
                      "min-h-10 rounded-lg border px-1 text-xs font-semibold sm:text-sm",
                      item.prioridade === p.valor
                        ? p.valor === "urgente" ? "border-red-600 bg-red-600 text-white"
                          : p.valor === "recomendado" ? "border-amber-500 bg-amber-500 text-white"
                          : "border-[#475569] bg-[#475569] text-white"
                        : "border-slate-300 bg-white text-slate-600",
                    )}
                  >
                    {p.rotulo}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => removerItem(item._k)} className="min-h-10 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50">
                Remover
              </button>
            </div>

            <label className="mt-3 flex flex-col gap-1 text-sm">
              <span className="text-xs font-medium text-slate-600">
                Por que é necessário (o cliente vê){item.foto_path ? " · com foto do diagnóstico" : ""}
              </span>
              <textarea
                rows={1}
                maxLength={500}
                value={item.justificativa ?? ""}
                onChange={(e) => alterarItem(item._k, { justificativa: e.target.value || null })}
                placeholder="Ex.: folga na bieleta, barulho ao passar em lombadas"
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>

            {item.tipo === "peca" && (
              <div className="mt-3 flex flex-col">
                <Cotacoes item={item} fornecedores={fornecedores} margem={margem} veiculo={veiculo} oficina={oficina}
                  onAlterar={(p) => alterarItem(item._k, p)} />
              </div>
            )}
          </li>
        ))}
      </ol>

      {seletor ? (
        <SeletorItem tipo={seletor} servicos={servicos} pecas={pecas} onFechar={() => setSeletor(null)}
          onEscolher={(e) => adicionar(seletor, e)} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Botao type="button" variante="secundario" onClick={() => setSeletor("servico")}>+ Serviço</Botao>
          <Botao type="button" variante="secundario" onClick={() => setSeletor("peca")}>+ Peça</Botao>
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <dl className="flex flex-col gap-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-slate-600">Serviços</dt><dd className="tabular-nums">{moeda(totais.servicos)}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-600">Peças</dt><dd className="tabular-nums">{moeda(totais.pecas)}</dd></div>
        </dl>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <CampoNumero rotulo="Desconto no total" prefixo="R$" valor={dados.desconto}
            onValor={(v) => setDados((d) => ({ ...d, desconto: v ?? 0 }))} />
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-600">Válido até</span>
            <input type="date" value={dados.validade ?? ""} onChange={(e) => setDados((d) => ({ ...d, validade: e.target.value || null }))}
              className={inputBase} />
          </label>
        </div>
        <div className="mt-3 flex items-baseline justify-between border-t border-slate-200 pt-3">
          <span className="font-semibold">Total</span>
          <span className={cx("text-2xl font-bold tabular-nums", totais.total < 0 && "text-red-700")}>{moeda(totais.total)}</span>
        </div>
        {lucroPecas !== 0 && (
          <p className="mt-1 text-right text-xs text-slate-500">Margem estimada nas peças: {moeda(lucroPecas)} (só você vê)</p>
        )}
        <label className="mt-3 flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-600">Observações para o cliente</span>
          <textarea rows={3} value={dados.observacoes} onChange={(e) => setDados((d) => ({ ...d, observacoes: e.target.value }))}
            placeholder="Ex.: garantia de 90 dias nos serviços; pagamento em até 3× no cartão"
            className="rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-marca-500 sm:text-sm" />
        </label>
      </section>

      <div className="flex flex-col gap-2 sm:flex-row-reverse">
        <Botao type="button" onClick={enviar} disabled={enviando} className="sm:min-w-56">
          {enviando ? "Enviando…" : "Enviar ao cliente"}
        </Botao>
        <Botao type="button" variante="perigo" onClick={excluir} disabled={enviando}>Excluir rascunho</Botao>
      </div>
    </div>
  );
}
