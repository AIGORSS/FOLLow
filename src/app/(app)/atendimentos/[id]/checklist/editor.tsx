"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { agruparPorCategoria, resumoItens, type DadosChecklist } from "@/lib/checklist";
import { comprimirImagem } from "@/lib/imagem";
import {
  NIVEIS_COMBUSTIVEL, NOMES_AVARIA, type Avaria, type Checklist, type SituacaoItem, type TipoAvaria,
} from "@/lib/tipos";
import { Alerta, Botao } from "@/components/ui";
import { MapaCarro } from "@/components/checklist/mapa-carro";
import { CampoAssinatura, type AssinaturaHandle } from "@/components/checklist/assinatura";
import { finalizarChecklist, registrarFoto, removerFoto, salvarChecklist } from "../../actions";

type Foto = { id: string; url: string };
type StatusSalvar = "salvo" | "pendente" | "salvando" | "erro";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const BOTOES_SITUACAO: { valor: Exclude<SituacaoItem, null>; rotulo: string; ativo: string }[] = [
  { valor: "ok", rotulo: "OK", ativo: "bg-green-600 text-white border-green-600" },
  { valor: "avaria", rotulo: "Avaria", ativo: "bg-marca-600 text-white border-marca-600" },
  { valor: "ausente", rotulo: "Ausente", ativo: "bg-[#475569] text-white border-[#475569]" },
];

function Secao({ id, titulo, children, extra }: { id?: string; titulo: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

export function EditorChecklist({
  checklist, fotosIniciais, clienteNome,
}: {
  checklist: Checklist;
  fotosIniciais: Foto[];
  clienteNome: string;
}) {
  const [dados, setDados] = useState<DadosChecklist>({
    km: checklist.km,
    combustivel: checklist.combustivel as DadosChecklist["combustivel"],
    itens: checklist.itens.map((i) => ({ ...i, obs: i.obs ?? "" })),
    avarias: checklist.avarias,
    objetos: checklist.objetos,
    observacoes: checklist.observacoes,
  });
  const [status, setStatus] = useState<StatusSalvar>("salvo");
  const [fotos, setFotos] = useState<Foto[]>(fotosIniciais);
  const [enviandoFotos, setEnviandoFotos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [avariaSelecionada, setAvariaSelecionada] = useState<number | null>(null);
  const [assinadoPor, setAssinadoPor] = useState(clienteNome);
  const [finalizando, iniciarFinalizacao] = useTransition();
  const assinatura = useRef<AssinaturaHandle>(null);
  const primeiraRender = useRef(true);

  // Salvamento automático (1,2 s após a última alteração).
  useEffect(() => {
    if (primeiraRender.current) { primeiraRender.current = false; return; }
    setStatus("pendente");
    const t = setTimeout(async () => {
      setStatus("salvando");
      const r = await salvarChecklist(checklist.id, dados);
      setStatus(r.erro ? "erro" : "salvo");
      if (r.erro) setErro(r.erro);
    }, 1200);
    return () => clearTimeout(t);
  }, [dados, checklist.id]);

  const alterar = (parcial: Partial<DadosChecklist>) => setDados((d) => ({ ...d, ...parcial }));
  const alterarItem = (indice: number, parcial: Partial<DadosChecklist["itens"][number]>) =>
    setDados((d) => ({ ...d, itens: d.itens.map((i, k) => (k === indice ? { ...i, ...parcial } : i)) }));
  const alterarAvaria = (indice: number, parcial: Partial<Avaria>) =>
    setDados((d) => ({ ...d, avarias: d.avarias.map((a, k) => (k === indice ? { ...a, ...parcial } : a)) }));

  async function enviarFotos(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    const supabase = createClient();
    setErro(null);
    for (const arquivo of Array.from(arquivos)) {
      setEnviandoFotos((n) => n + 1);
      try {
        const blob = await comprimirImagem(arquivo);
        const path = `${checklist.oficina_id}/${checklist.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from("checklists").upload(path, blob, { contentType: "image/jpeg" });
        if (error) throw new Error(error.message);
        const r = await registrarFoto(checklist.id, path);
        if (r.erro || !r.id) throw new Error(r.erro ?? "Falha ao registrar a foto");
        setFotos((f) => [...f, { id: r.id!, url: r.url ?? URL.createObjectURL(blob) }]);
      } catch (e) {
        setErro(`Não foi possível enviar a foto: ${(e as Error).message}`);
      } finally {
        setEnviandoFotos((n) => n - 1);
      }
    }
  }

  async function apagarFoto(id: string) {
    if (!confirm("Remover esta foto?")) return;
    const r = await removerFoto(id);
    if (r.erro) setErro(r.erro);
    else setFotos((f) => f.filter((x) => x.id !== id));
  }

  function finalizar() {
    setErro(null);
    if (dados.km == null) {
      setErro("Informe a quilometragem antes de finalizar.");
      document.getElementById("entrada")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (assinadoPor.trim().length < 2) return setErro("Informe o nome de quem está assinando.");
    if (!assinatura.current || assinatura.current.vazia()) return setErro("Peça para o cliente assinar no quadro.");
    if (enviandoFotos > 0) return setErro("Aguarde o envio das fotos terminar.");

    iniciarFinalizacao(async () => {
      const blob = await assinatura.current!.paraBlob();
      if (!blob) return setErro("Não foi possível ler a assinatura.");
      const path = `${checklist.oficina_id}/${checklist.id}/assinatura-${Date.now()}.png`;
      const { error } = await createClient().storage.from("checklists").upload(path, blob, { contentType: "image/png" });
      if (error) return setErro(`Falha ao enviar a assinatura: ${error.message}`);
      const r = await finalizarChecklist(checklist.id, dados, { assinado_por: assinadoPor, assinatura_path: path });
      if (r?.erro) setErro(r.erro);
    });
  }

  const resumo = resumoItens(dados.itens);
  const textoStatus = { salvo: "Salvo", pendente: "Alterações não salvas", salvando: "Salvando…", erro: "Erro ao salvar" }[status];

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-[57px] z-10 -mx-4 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/95 px-4 py-2 text-sm backdrop-blur md:top-0 md:mx-0 md:rounded-lg md:border">
        <span className="text-slate-600">
          {resumo.total - resumo.pendente}/{resumo.total} itens · {dados.avarias.length} avarias · {fotos.length} fotos
        </span>
        <span aria-live="polite" className={cx("font-medium", status === "erro" ? "text-red-700" : status === "salvo" ? "text-green-700" : "text-slate-500")}>
          {textoStatus}
        </span>
      </div>

      {erro && <Alerta>{erro}</Alerta>}

      <Secao id="entrada" titulo={checklist.tipo === "saida" ? "Saída do veículo" : "Entrada do veículo"}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="km" className="text-sm font-medium text-slate-700">Quilometragem (km)</label>
            <input
              id="km"
              inputMode="numeric"
              value={dados.km?.toLocaleString("pt-BR") ?? ""}
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, "");
                alterar({ km: d ? Math.min(Number(d), 9_999_999) : null });
              }}
              className="min-h-11 rounded-lg border border-slate-300 px-3 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-marca-500"
            />
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-slate-700">Combustível</legend>
            <div className="grid grid-cols-5 gap-1.5">
              {NIVEIS_COMBUSTIVEL.map((n) => (
                <button
                  key={n.valor}
                  type="button"
                  aria-pressed={dados.combustivel === n.valor}
                  onClick={() => alterar({ combustivel: n.valor })}
                  className={cx(
                    "min-h-11 rounded-lg border text-sm font-semibold",
                    dados.combustivel === n.valor ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-700",
                  )}
                >
                  {n.rotulo}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      </Secao>

      {agruparPorCategoria(dados.itens).map(([categoria, itens]) => {
        const feitos = itens.filter((i) => i.situacao).length;
        return (
          <Secao
            key={categoria}
            titulo={categoria}
            extra={
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">{feitos}/{itens.length}</span>
                <button
                  type="button"
                  onClick={() => setDados((d) => ({
                    ...d,
                    itens: d.itens.map((i) => (i.categoria === categoria && !i.situacao ? { ...i, situacao: "ok" } : i)),
                  }))}
                  className="rounded-md border border-green-600 px-2 py-1 text-xs font-semibold text-green-700 hover:bg-green-50"
                >
                  Restantes OK
                </button>
              </div>
            }
          >
            <ul className="divide-y divide-slate-100">
              {itens.map((i) => (
                <li key={i.indice} className="py-2.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm font-medium">{i.item}</span>
                    <div className="grid grid-cols-3 gap-1.5 sm:w-64" role="group" aria-label={i.item}>
                      {BOTOES_SITUACAO.map((b) => (
                        <button
                          key={b.valor}
                          type="button"
                          aria-pressed={i.situacao === b.valor}
                          onClick={() => alterarItem(i.indice, { situacao: i.situacao === b.valor ? null : b.valor })}
                          className={cx(
                            "min-h-10 rounded-lg border text-sm font-semibold",
                            i.situacao === b.valor ? b.ativo : "border-slate-300 bg-white text-slate-600",
                          )}
                        >
                          {b.rotulo}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(i.situacao === "avaria" || i.situacao === "ausente") && (
                    <input
                      aria-label={`Observação: ${i.item}`}
                      placeholder="Descreva (opcional)"
                      value={i.obs ?? ""}
                      maxLength={300}
                      onChange={(e) => alterarItem(i.indice, { obs: e.target.value })}
                      className="mt-2 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-marca-500"
                    />
                  )}
                </li>
              ))}
            </ul>
          </Secao>
        );
      })}

      <Secao titulo="Avarias na lataria">
        <p className="mb-3 text-sm text-slate-600">Toque no desenho onde há risco, amassado ou peça quebrada.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <MapaCarro
            avarias={dados.avarias}
            destaque={avariaSelecionada}
            onMarcar={(x, y) => {
              setDados((d) => ({ ...d, avarias: [...d.avarias, { x, y, tipo: "risco", descricao: "" }] }));
              setAvariaSelecionada(dados.avarias.length);
            }}
          />
          <ol className="flex flex-col gap-3">
            {dados.avarias.length === 0 && <li className="text-sm text-slate-500">Nenhuma avaria marcada.</li>}
            {dados.avarias.map((a, k) => (
              <li key={k} className={cx("rounded-lg border p-2", avariaSelecionada === k ? "border-marca-500" : "border-slate-200")}>
                <div className="flex items-center gap-2">
                  <span className="w-5 text-sm font-bold">{k + 1}.</span>
                  <select
                    aria-label={`Tipo da avaria ${k + 1}`}
                    value={a.tipo}
                    onFocus={() => setAvariaSelecionada(k)}
                    onChange={(e) => alterarAvaria(k, { tipo: e.target.value as TipoAvaria })}
                    className="min-h-10 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                  >
                    {(Object.keys(NOMES_AVARIA) as TipoAvaria[]).map((t) => <option key={t} value={t}>{NOMES_AVARIA[t]}</option>)}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remover avaria ${k + 1}`}
                    onClick={() => { setDados((d) => ({ ...d, avarias: d.avarias.filter((_, j) => j !== k) })); setAvariaSelecionada(null); }}
                    className="min-h-10 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50"
                  >
                    Remover
                  </button>
                </div>
                <input
                  aria-label={`Descrição da avaria ${k + 1}`}
                  placeholder="Descrição (ex.: risco na porta)"
                  value={a.descricao}
                  maxLength={200}
                  onFocus={() => setAvariaSelecionada(k)}
                  onChange={(e) => alterarAvaria(k, { descricao: e.target.value })}
                  className="mt-2 min-h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </li>
            ))}
          </ol>
        </div>
      </Secao>

      <Secao titulo="Fotos">
        <div className="mb-3 flex flex-wrap gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white hover:bg-marca-700">
            Tirar foto
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { enviarFotos(e.target.files); e.target.value = ""; }} />
          </label>
          <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100">
            Escolher da galeria
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { enviarFotos(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
        {enviandoFotos > 0 && <p className="mb-2 text-sm text-slate-600" aria-live="polite">Enviando {enviandoFotos} foto(s)…</p>}
        {fotos.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma foto ainda. Fotografe as quatro laterais e qualquer avaria.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {fotos.map((f, k) => (
              <div key={f.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={`Foto ${k + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                <button
                  type="button"
                  aria-label={`Remover foto ${k + 1}`}
                  onClick={() => apagarFoto(f.id)}
                  className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-lg leading-none text-white"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </Secao>

      <Secao titulo="Observações">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="objetos" className="text-sm font-medium text-slate-700">Objetos deixados no veículo</label>
            <textarea id="objetos" rows={2} value={dados.objetos ?? ""} maxLength={1000}
              placeholder="Ex.: cadeirinha infantil, óculos no porta-luvas"
              onChange={(e) => alterar({ objetos: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="observacoes" className="text-sm font-medium text-slate-700">Outras observações</label>
            <textarea id="observacoes" rows={3} value={dados.observacoes ?? ""} maxLength={2000}
              onChange={(e) => alterar({ observacoes: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" />
          </div>
        </div>
      </Secao>

      <Secao id="assinatura" titulo="Assinatura do cliente">
        <p className="mb-3 text-sm text-slate-600">
          {checklist.tipo === "saida"
            ? "Mostre o check-list ao cliente. Ao assinar, ele confirma que recebeu o veículo no estado registrado."
            : "Mostre o check-list ao cliente. Ao assinar, ele concorda com o estado do veículo registrado."}
          Depois de assinado, o check-list não pode mais ser alterado.
        </p>
        <div className="mb-3 flex flex-col gap-1.5">
          <label htmlFor="assinado_por" className="text-sm font-medium text-slate-700">Nome de quem assina</label>
          <input id="assinado_por" value={assinadoPor} onChange={(e) => setAssinadoPor(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 px-3 text-base sm:text-sm" />
        </div>
        <CampoAssinatura ref={assinatura} />
        {resumo.pendente > 0 && (
          <p className="mt-3 text-sm text-marca-700">Atenção: {resumo.pendente} item(ns) não verificados.</p>
        )}
        <Botao type="button" onClick={finalizar} disabled={finalizando} className="mt-4 w-full">
          {finalizando ? "Finalizando…" : "Finalizar check-list"}
        </Botao>
      </Secao>
    </div>
  );
}
