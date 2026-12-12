"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  POSICOES_FOTO, SITUACOES, agruparPorCategoria, novoId, posicoesFaltando, regiaoAvaria, resumoItens, rotuloSituacao,
  situacaoPorMedida, textoMarcaDagua, type DadosChecklist,
} from "@/lib/checklist";
import { comprimirImagem } from "@/lib/imagem";
import {
  NIVEIS_COMBUSTIVEL, NOMES_AVARIA, type Avaria, type Checklist, type ItemChecklist, type Pertence, type SituacaoItem, type TipoAvaria,
} from "@/lib/tipos";
import { Alerta, Botao } from "@/components/ui";
import { MapaCarro } from "@/components/checklist/mapa-carro";
import { CampoAssinatura, type AssinaturaHandle } from "@/components/checklist/assinatura";
import { BotaoDitado, juntarTexto } from "@/components/checklist/ditado";
import { ComparacaoChecklists } from "@/components/checklist/comparacao";
import { BotaoLerDaFoto } from "@/components/checklist/leitor";
import { GravadorVideo, extensaoVideo } from "@/components/checklist/video";
import {
  apagarRascunho, assinarConexao, ehFalhaDeRede, enfileirarEnvio, estaOnline, guardarRascunho, lerRascunho, listarEnvios, removerEnvio,
} from "@/lib/offline";
import { extrairKm } from "@/lib/leitura";
import { linkWhatsApp } from "@/lib/validacao";
import {
  adicionarAoOrcamento, finalizarChecklist, gerarLinkAssinatura, registrarFoto, removerFoto, salvarChecklist,
} from "../../actions";
import { BotaoCamera, Miniaturas, type Foto } from "./fotos";
import { Icone } from "@/components/icone";

type StatusSalvar = "salvo" | "pendente" | "salvando" | "erro" | "offline";

/** Envia o arquivo ao Storage e registra no check-list. Lança erro (de rede ou do servidor). */
async function subirArquivo(checklistId: string, path: string, blob: Blob, contentType: string, referencia: string | null) {
  const { error } = await createClient().storage.from("checklists").upload(path, blob, { contentType });
  // Já enviado numa tentativa anterior (a conexão caiu antes do registro): segue para registrar.
  if (error && !/exist|duplicate/i.test(error.message)) throw new Error(error.message);
  const r = await registrarFoto(checklistId, path, referencia);
  if (r.erro || !r.id) throw new Error(r.erro ?? "Falha ao registrar o arquivo");
  return { id: r.id, url: r.url ?? null };
}

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const ATIVO: Record<Exclude<SituacaoItem, null>, string> = {
  ok: "bg-green-600 text-white border-green-600",
  atencao: "bg-amber-500 text-white border-amber-500",
  avaria: "bg-red-600 text-white border-red-600",
  ausente: "bg-[#475569] text-white border-[#475569]",
};

const campo = "min-h-10 w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-marca-500";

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

type Referencia = { km: number | null; combustivel: number | null; itens: ItemChecklist[]; avarias: Avaria[]; pertences?: Pertence[] | null };

export function EditorChecklist({
  checklist, fotosIniciais, fotosEntrada = [], clienteNome, placa, atendimentoId, entrada = null, avariasAnteriores = [],
  linkInicial = null, kmAnterior = null,
}: {
  checklist: Checklist;
  fotosIniciais: Foto[];
  /** Na saída: fotos dos pertences registradas na entrada, para conferência. */
  fotosEntrada?: Foto[];
  clienteNome: string;
  placa: string | null;
  atendimentoId: string;
  /** Na saída: o check-list de entrada assinado, para comparar. */
  entrada?: Referencia | null;
  /** Na entrada: avarias registradas na visita anterior deste veículo. */
  avariasAnteriores?: Avaria[];
  /** Link de assinatura remota já gerado. */
  linkInicial?: string | null;
  /** Último km conhecido do veículo (ajuda a escolher o valor lido do painel). */
  kmAnterior?: number | null;
}) {
  const saida = checklist.tipo === "saida";
  const [dados, setDados] = useState<DadosChecklist>({
    km: checklist.km,
    combustivel: checklist.combustivel as DadosChecklist["combustivel"],
    itens: checklist.itens.map((i) => ({ ...i, obs: i.obs ?? "" })),
    // Avarias antigas não têm id; recebem um estável pela posição.
    avarias: checklist.avarias.map((a, k) => ({ ...a, id: a.id ?? `a${k}` })),
    pertences: checklist.pertences ?? [],
    objetos: checklist.objetos,
    observacoes: checklist.observacoes,
  });
  const [status, setStatus] = useState<StatusSalvar>("salvo");
  const [fotos, setFotos] = useState<Foto[]>(fotosIniciais);
  const [enviandoFotos, setEnviandoFotos] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; orcamentoId?: string } | null>(null);
  const [avariaSelecionada, setAvariaSelecionada] = useState<number | null>(null);
  const [novoPertence, setNovoPertence] = useState("");
  const [orcando, setOrcando] = useState<number | null>(null);
  const [assinadoPor, setAssinadoPor] = useState(clienteNome);
  const [finalizando, iniciarFinalizacao] = useTransition();
  const [link, setLink] = useState<{ url: string; telefone: string | null } | null>(linkInicial ? { url: linkInicial, telefone: null } : null);
  const [gerandoLink, setGerandoLink] = useState(false);
  const router = useRouter();
  const assinatura = useRef<AssinaturaHandle>(null);
  const primeiraRender = useRef(true);

  const online = useSyncExternalStore(assinarConexao, estaOnline, () => true);
  const versaoLocal = useRef(0);
  const sincronizando = useRef(false);

  // Envia ao servidor; sem internet, o rascunho fica no aparelho (já guardado antes).
  const salvarAgora = useEffectEvent(async (d: DadosChecklist, versao: number) => {
    if (!navigator.onLine) return setStatus("offline");
    setStatus("salvando");
    try {
      const r = await salvarChecklist(checklist.id, d);
      if (r.erro) { setStatus("erro"); setErro(r.erro); return; }
      if (versao === versaoLocal.current) {
        await apagarRascunho(checklist.id).catch(() => {});
        setStatus("salvo");
      }
    } catch (e) {
      setStatus(ehFalhaDeRede(e) ? "offline" : "erro");
    }
  });

  // Quando a internet volta: envia o rascunho e as fotos/vídeo guardados no aparelho.
  const sincronizar = useEffectEvent(async () => {
    if (sincronizando.current || !navigator.onLine) return;
    sincronizando.current = true;
    try {
      if (await lerRascunho(checklist.id).catch(() => undefined)) await salvarAgora(dados, versaoLocal.current);
      for (const envio of await listarEnvios(checklist.id).catch(() => [])) {
        const idLocal = `pendente:${envio.id}`;
        try {
          const r = await subirArquivo(checklist.id, envio.path, envio.blob, envio.contentType, envio.referencia);
          await removerEnvio(envio.id);
          setFotos((f) => f.map((x) => (x.id === idLocal ? { id: r.id, url: r.url ?? x.url, referencia: x.referencia } : x)));
        } catch (e) {
          if (ehFalhaDeRede(e)) break;
          await removerEnvio(envio.id);
          setFotos((f) => f.filter((x) => x.id !== idLocal));
          setErro(`Um arquivo guardado no aparelho não pôde ser enviado: ${(e as Error).message}`);
        }
      }
    } finally {
      sincronizando.current = false;
    }
  });

  // Salvamento automático (1,2 s após a última alteração), sempre guardando uma cópia no aparelho.
  useEffect(() => {
    if (primeiraRender.current) { primeiraRender.current = false; return; }
    const versao = ++versaoLocal.current;
    setStatus("pendente");
    const t = setTimeout(async () => {
      await guardarRascunho({ checklistId: checklist.id, dados, salvoEm: Date.now() }).catch(() => {});
      await salvarAgora(dados, versao);
    }, 1200);
    return () => clearTimeout(t);
  }, [dados, checklist.id]);

  // Ao abrir: recupera o que ficou no aparelho (rascunho mais novo que o do servidor e arquivos não enviados).
  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const rascunho = await lerRascunho(checklist.id);
        const doServidor = checklist.updated_at ? Date.parse(checklist.updated_at) : 0;
        if (!cancelado && rascunho && rascunho.salvoEm > doServidor) {
          setDados(rascunho.dados as DadosChecklist);
          setAviso({ texto: "Recuperamos alterações feitas sem internet neste aparelho. Elas são enviadas automaticamente." });
        } else if (rascunho) {
          await apagarRascunho(checklist.id);
        }
        const envios = await listarEnvios(checklist.id);
        if (!cancelado && envios.length) {
          setFotos((f) => [
            ...f.filter((x) => !x.pendente),
            ...envios.map((e) => ({ id: `pendente:${e.id}`, url: URL.createObjectURL(e.blob), referencia: e.referencia, pendente: true })),
          ]);
        }
        if (!cancelado) await sincronizar();
      } catch {
        // Navegador sem IndexedDB (ex.: aba anônima antiga): segue só online.
      }
    })();
    const aoVoltar = () => void sincronizar();
    window.addEventListener("online", aoVoltar);
    return () => { cancelado = true; window.removeEventListener("online", aoVoltar); };
  }, [checklist.id, checklist.updated_at]);

  // Com o link de assinatura enviado, confere de tempos em tempos se o cliente já assinou
  // (a página redireciona para o atendimento quando o check-list estiver finalizado).
  useEffect(() => {
    if (!link) return;
    const t = setInterval(() => router.refresh(), 10000);
    return () => clearInterval(t);
  }, [link, router]);

  const itemEntrada = new Map((entrada?.itens ?? []).map((i) => [`${i.categoria}\u0000${i.item}`, i]));

  const alterar = (parcial: Partial<DadosChecklist>) => setDados((d) => ({ ...d, ...parcial }));
  const alterarItem = (indice: number, parcial: Partial<DadosChecklist["itens"][number]>) =>
    setDados((d) => ({ ...d, itens: d.itens.map((i, k) => (k === indice ? { ...i, ...parcial } : i)) }));
  const alterarAvaria = (indice: number, parcial: Partial<Avaria>) =>
    setDados((d) => ({ ...d, avarias: d.avarias.map((a, k) => (k === indice ? { ...a, ...parcial } : a)) }));
  const alterarPertence = (id: string, parcial: Partial<DadosChecklist["pertences"][number]>) =>
    setDados((d) => ({ ...d, pertences: d.pertences.map((p) => (p.id === id ? { ...p, ...parcial } : p)) }));

  const fotosDe = (referencia: string) => fotos.filter((f) => f.referencia === referencia);

  async function enviarFotos(arquivos: FileList | File[] | null, referencia: string | null) {
    if (!arquivos?.length) return;
    setErro(null);
    for (const arquivo of Array.from(arquivos)) {
      setEnviandoFotos((n) => n + 1);
      try {
        const blob = await comprimirImagem(arquivo, { marcaDagua: textoMarcaDagua(new Date(), placa) });
        await enviarOuGuardar(blob, "image/jpeg", "jpg", referencia);
      } catch (e) {
        setErro(`Não foi possível enviar a foto: ${(e as Error).message}`);
      } finally {
        setEnviandoFotos((n) => n - 1);
      }
    }
  }

  /** Envia a foto/vídeo; sem internet, guarda no aparelho para enviar depois. */
  async function enviarOuGuardar(blob: Blob, contentType: string, extensao: string, referencia: string | null) {
    const path = `${checklist.oficina_id}/${checklist.id}/${crypto.randomUUID()}.${extensao}`;
    try {
      if (!navigator.onLine) throw new TypeError("offline");
      const r = await subirArquivo(checklist.id, path, blob, contentType, referencia);
      setFotos((f) => [...f, { id: r.id, url: r.url ?? URL.createObjectURL(blob), referencia }]);
    } catch (e) {
      if (!ehFalhaDeRede(e)) throw e;
      const id = crypto.randomUUID();
      await enfileirarEnvio({ id, checklistId: checklist.id, path, referencia, blob, contentType });
      setFotos((f) => [...f, { id: `pendente:${id}`, url: URL.createObjectURL(blob), referencia, pendente: true }]);
    }
  }

  async function enviarVideo(video: Blob, tipo: string) {
    setErro(null);
    const anterior = fotosDe("video:volta").map((f) => f.id);
    if (!(await apagarFotos(anterior, false))) return;
    setEnviandoFotos((n) => n + 1);
    try {
      await enviarOuGuardar(video, tipo, extensaoVideo(tipo), "video:volta");
    } catch (e) {
      setErro(`Não foi possível enviar o vídeo: ${(e as Error).message}`);
    } finally {
      setEnviandoFotos((n) => n - 1);
    }
  }

  async function apagarFotos(ids: string[], perguntar = true) {
    if (!ids.length) return true;
    if (perguntar && !confirm(ids.length > 1 ? `Remover ${ids.length} fotos?` : "Remover esta foto?")) return false;
    for (const id of ids) {
      if (id.startsWith("pendente:")) {
        await removerEnvio(id.slice("pendente:".length)).catch(() => {});
        setFotos((f) => f.filter((x) => x.id !== id));
        continue;
      }
      const r = await removerFoto(id);
      if (r.erro) { setErro(r.erro); return false; }
      setFotos((f) => f.filter((x) => x.id !== id));
    }
    return true;
  }

  async function removerAvaria(k: number) {
    const a = dados.avarias[k];
    const vinculadas = fotosDe(`avaria:${a.id}`).map((f) => f.id);
    if (!confirm(vinculadas.length ? `Remover a avaria ${k + 1} e suas ${vinculadas.length} foto(s)?` : `Remover a avaria ${k + 1}?`)) return;
    if (!(await apagarFotos(vinculadas, false))) return;
    setDados((d) => ({ ...d, avarias: d.avarias.filter((x) => x.id !== a.id) }));
    setAvariaSelecionada(null);
  }

  async function removerPertence(id: string) {
    const vinculadas = fotosDe(`pertence:${id}`).map((f) => f.id);
    if (!confirm("Remover este pertence?")) return;
    if (!(await apagarFotos(vinculadas, false))) return;
    setDados((d) => ({ ...d, pertences: d.pertences.filter((p) => p.id !== id) }));
  }

  function incluirPertence() {
    const descricao = novoPertence.trim();
    if (!descricao) return;
    setDados((d) => ({ ...d, pertences: [...d.pertences, { id: novoId(), descricao: descricao.slice(0, 120), devolvido: null }] }));
    setNovoPertence("");
  }

  async function orcar(indice: number) {
    setErro(null);
    setAviso(null);
    setOrcando(indice);
    try {
      // Garante que a marcação e a observação estejam salvas antes de copiar para o orçamento.
      const salvo = await salvarChecklist(checklist.id, dados);
      if (salvo.erro) return setErro(salvo.erro);
      const r = await adicionarAoOrcamento(checklist.id, indice);
      if (r.erro) return setErro(r.erro);
      alterarItem(indice, { orcado: true });
      setAviso({ texto: `“${dados.itens[indice].item}” incluído no orçamento (defina o preço no orçamento).`, orcamentoId: r.orcamentoId });
    } finally {
      setOrcando(null);
    }
  }

  const pendentes = fotos.filter((f) => f.pendente).length;
  const faltandoPosicoes = saida ? [] : posicoesFaltando(fotos.map((f) => f.referencia));

  async function enviarParaAssinar() {
    setErro(null);
    if (!online) return setErro("Sem internet. Conecte-se para gerar o link de assinatura.");
    if (enviandoFotos > 0 || pendentes > 0) return setErro("Aguarde o envio das fotos terminar.");
    setGerandoLink(true);
    try {
      const r = await gerarLinkAssinatura(checklist.id, dados);
      if (r.erro || !r.url) return setErro(r.erro ?? "Não foi possível gerar o link.");
      setLink({ url: r.url, telefone: r.telefone ?? null });
      setStatus("salvo");
    } finally {
      setGerandoLink(false);
    }
  }

  function copiarAnteriores() {
    setDados((d) => ({
      ...d,
      avarias: [...d.avarias, ...avariasAnteriores.map((a) => ({
        id: novoId(), x: a.x, y: a.y, tipo: a.tipo, descricao: a.descricao, preexistente: true,
      }))].slice(0, 60),
    }));
  }

  function finalizar() {
    setErro(null);
    if (!online) return setErro("Sem internet. O check-list está salvo no aparelho; finalize quando a conexão voltar.");
    if (dados.km == null) {
      setErro("Informe a quilometragem antes de finalizar.");
      document.getElementById("entrada")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (faltandoPosicoes.length) {
      setErro(`Faltam fotos obrigatórias: ${faltandoPosicoes.map((p) => p.rotulo).join(", ")}.`);
      document.getElementById("fotos-veiculo")?.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (dados.pertences.some((p) => !p.descricao.trim())) return setErro("Descreva todos os pertences (ou remova os vazios).");
    if (assinadoPor.trim().length < 2) return setErro("Informe o nome de quem está assinando.");
    if (!assinatura.current || assinatura.current.vazia()) return setErro("Peça para o cliente assinar no quadro.");
    if (enviandoFotos > 0 || pendentes > 0) return setErro("Aguarde o envio das fotos terminar.");
    const naoConferidos = saida ? dados.pertences.filter((p) => !p.devolvido) : [];
    if (naoConferidos.length && !confirm(`${naoConferidos.length} pertence(s) não marcados como devolvidos. Finalizar mesmo assim?`)) return;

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
  const textoStatus = {
    salvo: "Salvo", pendente: "Alterações não salvas", salvando: "Salvando…", erro: "Erro ao salvar",
    offline: "Salvo no aparelho",
  }[status];
  const video = fotosDe("video:volta").at(-1);
  const avulsas = fotos.filter((f) => !f.referencia);
  const obrigatorias = POSICOES_FOTO.filter((p) => p.obrigatoria);

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-[57px] z-10 -mx-4 flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/95 px-4 py-2 text-sm backdrop-blur md:top-0 md:mx-0 md:rounded-lg md:border">
        <span className="text-slate-600">
          {resumo.total - resumo.pendente}/{resumo.total} itens · {dados.avarias.length} avarias · {fotos.filter((f) => !f.referencia?.startsWith("video:")).length} fotos
        </span>
        <span aria-live="polite" className={cx("font-medium", status === "erro" ? "text-red-700" : status === "salvo" ? "text-green-700" : "text-slate-500")}>
          {enviandoFotos > 0 ? `Enviando ${enviandoFotos} arquivo(s)…` : textoStatus}
        </span>
      </div>
      {(!online || pendentes > 0) && (
        <div role="status" className="-mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {!online && <strong>Sem internet. </strong>}
          {!online ? "Pode continuar: tudo fica salvo neste aparelho e é enviado quando a conexão voltar." : "Enviando o que ficou guardado no aparelho…"}
          {pendentes > 0 && ` ${pendentes} arquivo(s) aguardando envio.`}
        </div>
      )}

      {erro && <Alerta>{erro}</Alerta>}
      {saida && entrada && <ComparacaoChecklists entrada={entrada} saida={dados} />}
      {aviso && (
        <Alerta tipo="sucesso">
          {aviso.texto}{" "}
          {aviso.orcamentoId && (
            <Link href={`/atendimentos/${atendimentoId}/orcamento/${aviso.orcamentoId}`} className="font-semibold underline">
              Abrir orçamento
            </Link>
          )}
        </Alerta>
      )}

      <Secao id="entrada" titulo={saida ? "Saída do veículo" : "Entrada do veículo"}>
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
            <BotaoLerDaFoto
              rotulo="Ler km pela foto do painel"
              caracteres="0123456789KMkm.: "
              extrair={(texto) => extrairKm(texto, kmAnterior)}
              formatar={(v) => `${v.toLocaleString("pt-BR")} km`}
              onEscolher={(v) => alterar({ km: v })}
              onFoto={(foto) => { if (!saida && !fotosDe("slot:painel").length) void enviarFotos([foto], "slot:painel"); }}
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

      <Secao
        id="fotos-veiculo"
        titulo="Fotos do veículo"
        extra={!saida && (
          <span className={cx("text-xs font-semibold", faltandoPosicoes.length ? "text-marca-700" : "text-green-700")}>
            {obrigatorias.length - faltandoPosicoes.length}/{obrigatorias.length} obrigatórias
          </span>
        )}
      >
        <p className="mb-3 text-sm text-slate-600">
          Cada foto recebe data, hora{placa ? " e placa" : ""} gravadas na imagem.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {POSICOES_FOTO.map((p) => {
            const lista = fotosDe(`slot:${p.id}`);
            const ultima = lista.at(-1);
            return (
              <div key={p.id} className="flex flex-col gap-1">
                {ultima ? (
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ultima.url} alt={p.rotulo} className="aspect-[4/3] w-full rounded-lg object-cover" />
                    <button
                      type="button"
                      aria-label={`Remover foto: ${p.rotulo}`}
                      onClick={() => apagarFotos(lista.map((f) => f.id))}
                      className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-lg leading-none text-white"
                    >
                      ×
                    </button>
                    <span className="absolute bottom-1 left-1 rounded bg-green-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">✓ {p.rotulo}</span>
                  </div>
                ) : (
                  <label className={cx(
                    "flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-2 text-center text-xs font-semibold",
                    p.obrigatoria && !saida ? "border-marca-500 text-marca-700" : "border-slate-300 text-slate-600",
                  )}>
                    <Icone nome="camera" className="h-7 w-7" />
                    {p.rotulo}{p.obrigatoria && !saida && " *"}
                    <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={`Foto: ${p.rotulo}`}
                      onChange={(e) => { enviarFotos(e.target.files, `slot:${p.id}`); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </Secao>

      <Secao id="video" titulo="Vídeo da volta no carro" extra={<span className="text-xs text-slate-500">opcional · até 1 min</span>}>
        {video ? (
          <div className="flex flex-col gap-2">
            <video src={video.url} controls playsInline preload="metadata" aria-label="Vídeo da volta no carro"
              className="aspect-video w-full rounded-lg bg-black" />
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className={video.pendente ? "text-amber-700" : "text-green-700"}>
                {video.pendente ? "Aguardando internet para enviar" : "✓ Vídeo registrado"}
              </span>
              <button type="button" onClick={() => apagarFotos([video.id])} className="min-h-10 rounded-lg px-3 font-semibold text-red-700 hover:bg-red-50">
                Remover vídeo
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-600">
              Dê a volta no carro filmando cada lado. Ajuda a mostrar ao cliente o estado do veículo com mais detalhe que as fotos.
            </p>
            <GravadorVideo onVideo={enviarVideo} desabilitado={enviandoFotos > 0} />
          </>
        )}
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
              {itens.map((i) => {
                const ref = `item:${i.indice}`;
                const comProblema = i.situacao === "avaria" || i.situacao === "atencao";
                return (
                  <li key={i.indice} className="py-2.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-sm font-medium">
                        {i.item}
                        {(() => {
                          const e = itemEntrada.get(`${i.categoria}\u0000${i.item}`);
                          if (!saida || !e || !e.situacao) return null;
                          return (
                            <span className={cx("block text-xs font-normal", e.situacao === "ok" ? "text-slate-500" : "text-amber-700")}>
                              Na entrada: {rotuloSituacao(e.situacao)}{e.valor != null ? ` · ${e.valor.toLocaleString("pt-BR")} ${e.medida?.unidade ?? ""}` : ""}{e.obs ? ` — ${e.obs}` : ""}
                            </span>
                          );
                        })()}
                      </span>
                      <div className="grid grid-cols-4 gap-1.5 sm:w-80" role="group" aria-label={i.item}>
                        {SITUACOES.map((b) => (
                          <button
                            key={b.valor}
                            type="button"
                            aria-pressed={i.situacao === b.valor}
                            onClick={() => alterarItem(i.indice, { situacao: i.situacao === b.valor ? null : b.valor })}
                            className={cx(
                              "min-h-10 rounded-lg border px-1 text-xs font-semibold sm:text-sm",
                              i.situacao === b.valor ? ATIVO[b.valor] : "border-slate-300 bg-white text-slate-600",
                            )}
                          >
                            {b.rotulo}
                          </button>
                        ))}
                      </div>
                    </div>
                    {i.medida && (
                      <div className="mt-2 flex items-center gap-2">
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                          Medição
                          <input
                            inputMode="decimal"
                            aria-label={`Medição de ${i.item} (${i.medida.unidade})`}
                            defaultValue={i.valor != null ? String(i.valor).replace(".", ",") : ""}
                            onChange={(e) => {
                              const t = e.target.value.replace(",", ".").replace(/[^\d.]/g, "");
                              const valor = t === "" ? null : Number(t);
                              if (valor != null && !Number.isFinite(valor)) return;
                              const auto = situacaoPorMedida(valor, i.medida);
                              alterarItem(i.indice, { valor, ...(auto ? { situacao: auto } : {}) });
                            }}
                            className="min-h-10 w-24 rounded-lg border border-slate-300 px-3 text-base font-semibold sm:text-sm"
                          />
                          <span className="text-slate-500">{i.medida.unidade}</span>
                        </label>
                        {(i.medida.min != null || i.medida.atencao != null) && (
                          <span className="text-xs text-slate-500">
                            {[i.medida.min != null && `mín. ${i.medida.min.toLocaleString("pt-BR")}`, i.medida.atencao != null && `atenção abaixo de ${i.medida.atencao.toLocaleString("pt-BR")}`].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </div>
                    )}
                    {i.situacao && i.situacao !== "ok" && (
                      <div className="mt-2 flex gap-1.5">
                        <input
                          aria-label={`Observação: ${i.item}`}
                          placeholder={comProblema ? "O que foi encontrado?" : "Descreva (opcional)"}
                          value={i.obs ?? ""}
                          maxLength={300}
                          onChange={(e) => alterarItem(i.indice, { obs: e.target.value })}
                          className={campo}
                        />
                        <BotaoDitado rotulo={`observação de ${i.item}`} onTexto={(t) => alterarItem(i.indice, { obs: juntarTexto(i.obs, t, 300) })} />
                      </div>
                    )}
                    {comProblema && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <BotaoCamera variante="compacto" rotulo="Foto do problema" onArquivos={(a) => enviarFotos(a, ref)} />
                        {!saida && (i.orcado ? (
                          <span className="text-xs font-semibold text-green-700">✓ No orçamento</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => orcar(i.indice)}
                            disabled={orcando !== null}
                            className="botao-3d botao-3d-claro min-h-10 rounded-lg border border-marca-600 px-3 text-xs font-semibold text-marca-700 hover:bg-marca-50 disabled:opacity-50"
                          >
                            {orcando === i.indice ? "Incluindo…" : "+ Adicionar ao orçamento"}
                          </button>
                        ))}
                        <Miniaturas className="w-full" fotos={fotosDe(ref)} rotulo={i.item} onRemover={(id) => apagarFotos([id])} />
                      </div>
                    )}
                    {!comProblema && fotosDe(ref).length > 0 && (
                      <Miniaturas className="mt-2" fotos={fotosDe(ref)} rotulo={i.item} onRemover={(id) => apagarFotos([id])} />
                    )}
                  </li>
                );
              })}
            </ul>
          </Secao>
        );
      })}

      <Secao titulo="Avarias na lataria">
        <p className="mb-3 text-sm text-slate-600">
          {saida
            ? "Marque só o que for novo. Os círculos cinza tracejados são as avarias registradas na entrada."
            : "Toque no desenho onde há risco, amassado, peça quebrada ou faltando. Fotografe cada avaria."}
        </p>
        {!saida && avariasAnteriores.length > 0 && !dados.avarias.some((a) => a.preexistente) && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <span>Na última visita este veículo tinha {avariasAnteriores.length} avaria(s) registrada(s).</span>
            <button type="button" onClick={copiarAnteriores}
              className="botao-3d botao-3d-claro min-h-10 rounded-lg border border-amber-600 bg-white px-3 text-xs font-semibold text-amber-800">
              Copiar como pré-existentes
            </button>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <MapaCarro
            avarias={dados.avarias}
            referencia={saida ? entrada?.avarias ?? [] : []}
            destaque={avariaSelecionada}
            onMarcar={(x, y) => {
              setDados((d) => ({ ...d, avarias: [...d.avarias, { id: novoId(), x, y, tipo: "risco", descricao: "" }] }));
              setAvariaSelecionada(dados.avarias.length);
            }}
          />
          <ol className="flex flex-col gap-3">
            {dados.avarias.length === 0 && <li className="text-sm text-slate-500">Nenhuma avaria marcada.</li>}
            {dados.avarias.map((a, k) => {
              const ref = `avaria:${a.id}`;
              return (
                <li key={a.id} className={cx("rounded-lg border p-2", avariaSelecionada === k ? "border-marca-500" : "border-slate-200")}>
                  {a.preexistente && <p className="mb-1 text-xs font-semibold text-amber-700">Pré-existente (visita anterior)</p>}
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
                      onClick={() => removerAvaria(k)}
                      className="min-h-10 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50"
                    >
                      Remover
                    </button>
                  </div>
                  <p className="mt-1 pl-7 text-xs text-slate-500">{regiaoAvaria(a.x, a.y)}</p>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      aria-label={`Descrição da avaria ${k + 1}`}
                      placeholder={a.tipo === "faltando" ? "Qual peça está faltando?" : a.tipo === "observacao" ? "O que observou (ex.: adesivo, película)" : "Descrição (opcional)"}
                      value={a.descricao}
                      maxLength={200}
                      onFocus={() => setAvariaSelecionada(k)}
                      onChange={(e) => alterarAvaria(k, { descricao: e.target.value })}
                      className={campo}
                    />
                    <BotaoDitado rotulo={`descrição da avaria ${k + 1}`} onTexto={(t) => alterarAvaria(k, { descricao: juntarTexto(a.descricao, t, 200) })} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <BotaoCamera variante="compacto" rotulo={fotosDe(ref).length ? "Outra foto" : "Fotografar avaria"} onArquivos={(f) => enviarFotos(f, ref)} />
                    <Miniaturas className="w-full" fotos={fotosDe(ref)} rotulo={`Avaria ${k + 1}`} onRemover={(id) => apagarFotos([id])} />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </Secao>

      <Secao titulo={saida ? "Conferência de pertences" : "Pertences do cliente"}>
        {saida ? (
          dados.pertences.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum pertence registrado na entrada.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {dados.pertences.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2">
                  {fotosEntrada.filter((f) => f.referencia === `pertence:${p.id}`).slice(0, 1).map((f) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={f.id} src={f.url} alt={p.descricao} className="h-14 w-14 rounded-lg object-cover" />
                  ))}
                  <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(p.devolvido)}
                      onChange={(e) => alterarPertence(p.id, { devolvido: e.target.checked })}
                      className="h-5 w-5 accent-green-600"
                    />
                    {p.descricao}
                  </label>
                  <span className={cx("text-xs font-semibold", p.devolvido ? "text-green-700" : "text-slate-500")}>
                    {p.devolvido ? "Devolvido" : "Conferir"}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-600">Registre o que ficou no carro (com foto) para conferir na devolução.</p>
            <ul className="mb-3 flex flex-col gap-3">
              {dados.pertences.map((p, k) => {
                const ref = `pertence:${p.id}`;
                return (
                  <li key={p.id} className="rounded-lg border border-slate-200 p-2">
                    <div className="flex gap-1.5">
                      <input
                        aria-label={`Pertence ${k + 1}`}
                        value={p.descricao}
                        maxLength={120}
                        onChange={(e) => alterarPertence(p.id, { descricao: e.target.value })}
                        className={campo}
                      />
                      <button type="button" aria-label={`Remover pertence ${k + 1}`} onClick={() => removerPertence(p.id)}
                        className="min-h-10 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50">
                        Remover
                      </button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <BotaoCamera variante="compacto" rotulo={fotosDe(ref).length ? "Outra foto" : "Fotografar"} onArquivos={(f) => enviarFotos(f, ref)} />
                      <Miniaturas className="w-full" fotos={fotosDe(ref)} rotulo={p.descricao} onRemover={(id) => apagarFotos([id])} />
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex gap-1.5">
              <input
                aria-label="Novo pertence"
                placeholder="Ex.: cadeirinha infantil, óculos no porta-luvas"
                value={novoPertence}
                maxLength={120}
                onChange={(e) => setNovoPertence(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); incluirPertence(); } }}
                className={campo}
              />
              <BotaoDitado rotulo="novo pertence" onTexto={(t) => setNovoPertence((v) => juntarTexto(v, t, 120))} />
              <button type="button" onClick={incluirPertence} disabled={!novoPertence.trim()}
                className="min-h-10 shrink-0 botao-3d botao-3d-primario rounded-lg bg-marca-600 px-3 text-sm font-semibold text-white disabled:opacity-50">
                Adicionar
              </button>
            </div>
          </>
        )}
        {dados.objetos && (
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor="objetos" className="text-sm font-medium text-slate-700">Objetos (anotação anterior)</label>
            <textarea id="objetos" rows={2} value={dados.objetos ?? ""} maxLength={1000}
              onChange={(e) => alterar({ objetos: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" />
          </div>
        )}
      </Secao>

      <Secao titulo="Outras fotos">
        <div className="mb-3 flex flex-wrap gap-2">
          <BotaoCamera variante="primario" rotulo="Tirar foto" onArquivos={(f) => enviarFotos(f, null)} />
          <BotaoCamera galeria rotulo="Escolher da galeria" onArquivos={(f) => enviarFotos(f, null)} />
        </div>
        {avulsas.length === 0 ? (
          <p className="text-sm text-slate-500">Fotos extras que não se encaixam nas posições, avarias ou itens.</p>
        ) : (
          <Miniaturas fotos={avulsas} rotulo="Outras fotos" onRemover={(id) => apagarFotos([id])} />
        )}
      </Secao>

      <Secao titulo="Observações">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="observacoes" className="text-sm font-medium text-slate-700">Outras observações</label>
            <BotaoDitado rotulo="observações" onTexto={(t) => alterar({ observacoes: juntarTexto(dados.observacoes, t, 2000) })} />
          </div>
          <textarea id="observacoes" rows={3} value={dados.observacoes ?? ""} maxLength={2000}
            onChange={(e) => alterar({ observacoes: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" />
        </div>
      </Secao>

      <Secao id="assinatura" titulo="Assinatura do cliente">
        <p className="mb-3 text-sm text-slate-600">
          {saida
            ? "Mostre o check-list ao cliente. Ao assinar, ele confirma que recebeu o veículo no estado registrado."
            : "Mostre o check-list ao cliente. Ao assinar, ele concorda com o estado do veículo registrado."}
          {" "}Depois de assinado, o check-list não pode mais ser alterado.
        </p>
        <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm">
          {link ? (
            <div className="flex flex-col gap-2">
              <p className="font-medium text-green-900">Link de assinatura pronto. Aguardando o cliente assinar no celular…</p>
              <p className="break-all text-xs text-slate-600">{link.url}</p>
              <div className="flex flex-wrap gap-2">
                {(() => {
                  const base = link.telefone ? linkWhatsApp(link.telefone) : null;
                  const texto = `Olá! Confira o check-list de ${saida ? "saída" : "entrada"} do seu veículo${placa ? ` ${placa}` : ""} e assine pelo celular: ${link.url}`;
                  return (
                    <a href={`${base ?? "https://wa.me/"}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center rounded-lg bg-green-600 px-3 text-xs font-semibold text-white">
                      Enviar pelo WhatsApp
                    </a>
                  );
                })()}
                <button type="button" onClick={() => navigator.clipboard?.writeText(link.url)}
                  className="botao-3d botao-3d-claro min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold">
                  Copiar link
                </button>
                <button type="button" onClick={enviarParaAssinar} disabled={gerandoLink}
                  className="min-h-10 rounded-lg px-3 text-xs font-semibold text-slate-700 underline disabled:opacity-50">
                  {gerandoLink ? "Atualizando…" : "Atualizar com as últimas alterações"}
                </button>
              </div>
              <p className="text-xs text-slate-600">Se você alterar o check-list depois de enviar, o cliente precisa abrir o link de novo antes de assinar.</p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-green-900">Cliente não está aqui? Mande o link e ele assina no próprio celular.</span>
              <button type="button" onClick={enviarParaAssinar} disabled={gerandoLink}
                className="min-h-10 rounded-lg bg-green-600 px-3 text-xs font-semibold text-white disabled:opacity-50">
                {gerandoLink ? "Gerando…" : "Assinar pelo celular do cliente"}
              </button>
            </div>
          )}
        </div>
        <div className="mb-3 flex flex-col gap-1.5">
          <label htmlFor="assinado_por" className="text-sm font-medium text-slate-700">Nome de quem assina</label>
          <input id="assinado_por" value={assinadoPor} onChange={(e) => setAssinadoPor(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 px-3 text-base sm:text-sm" />
        </div>
        <CampoAssinatura ref={assinatura} />
        {resumo.pendente > 0 && (
          <p className="mt-3 text-sm text-marca-700">Atenção: {resumo.pendente} item(ns) não verificados.</p>
        )}
        {faltandoPosicoes.length > 0 && (
          <p className="mt-1 text-sm text-marca-700">Faltam fotos: {faltandoPosicoes.map((p) => p.rotulo).join(", ")}.</p>
        )}
        <Botao type="button" onClick={finalizar} disabled={finalizando} className="mt-4 w-full">
          {finalizando ? "Finalizando…" : "Finalizar check-list"}
        </Botao>
      </Secao>
    </div>
  );
}
