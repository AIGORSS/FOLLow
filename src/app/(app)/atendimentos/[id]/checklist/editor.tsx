"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  POSICOES_FOTO, VISTAS, agruparPorCategoria, avisoKm, idCategoria, novoId, pendenciasChecklist, pendentesParaTudoOk, posicoesFaltando, regiaoAvaria, resumoItens, rotuloSituacao,
  situacoesDoItem, vistaDe,
  situacaoPorMedida, textoMarcaDagua, type DadosChecklist,
} from "@/lib/checklist";
import { comprimirImagem } from "@/lib/imagem";
import {
  NIVEIS_COMBUSTIVEL, NOMES_AVARIA, type Avaria, type Checklist, type ItemChecklist, type Pertence, type SituacaoItem, type TipoAvaria, type VistaCarro,
} from "@/lib/tipos";
import { Alerta, Botao } from "@/components/ui";
import { MapaCarro } from "@/components/checklist/mapa-carro";
import { SilhuetaVista } from "@/components/checklist/vistas-carro";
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

/** Cor parada (antes de escolher), ícone e borda da linha de cada situação. */
const PARADO: Record<Exclude<SituacaoItem, null>, string> = {
  ok: "border-green-200 text-green-700",
  atencao: "border-amber-200 text-amber-700",
  avaria: "border-red-200 text-red-700",
  ausente: "border-slate-300 text-slate-600",
};
const ICONE_SITUACAO: Record<Exclude<SituacaoItem, null>, string> = { ok: "✓", atencao: "!", avaria: "✕", ausente: "–" };
const BORDA_LINHA: Record<Exclude<SituacaoItem, null>, string> = {
  ok: "border-l-green-500", atencao: "border-l-amber-500", avaria: "border-l-red-500", ausente: "border-l-slate-400",
};

/** Ângulo de cada foto guiada: a silhueta mostra como enquadrar. */
const SILHUETA_FOTO: Partial<Record<string, VistaCarro>> = {
  frente: "frente", traseira: "traseira", lateral_esquerda: "esquerda", lateral_direita: "direita",
};

/** Grade dos botões conforme o número de respostas do item (2, 3 ou 4). */
const GRADE_BOTOES: Record<number, string> = { 2: "grid-cols-2 sm:w-52", 3: "grid-cols-3 sm:w-64", 4: "grid-cols-4 sm:w-80" };

/** Respostas do item; se já tiver uma fora das opções (check-list antigo), ela continua visível. */
function botoesDe(i: ItemChecklist) {
  const lista = situacoesDoItem(i);
  if (!i.situacao || lista.some((b) => b.valor === i.situacao)) return lista;
  const todas = situacoesDoItem({ ...i, opcoes: "todas" });
  return todas.filter((b) => b.valor === i.situacao || lista.some((l) => l.valor === b.valor));
}

type Recolher = { aberta: boolean; alternar: () => void; resumo?: React.ReactNode };

function Secao({ id, titulo, children, extra, recolher }: {
  id?: string; titulo: string; children: React.ReactNode; extra?: React.ReactNode; recolher?: Recolher;
}) {
  const aberta = recolher ? recolher.aberta : true;
  return (
    <section id={id} className="scroll-mt-44 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 md:scroll-mt-32">
      <div className={cx("flex items-center justify-between gap-2", aberta && "mb-3")}>
        {recolher ? (
          <button
            type="button" onClick={recolher.alternar} aria-expanded={aberta} aria-controls={id ? `${id}-corpo` : undefined}
            className="-my-2 flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span aria-hidden className={cx("text-slate-400 transition-transform", aberta && "rotate-90")}>›</span>
            <span className="min-w-0">
              <span className="block font-semibold">{titulo}</span>
              {!aberta && recolher.resumo && <span className="block text-xs text-slate-500">{recolher.resumo}</span>}
            </span>
          </button>
        ) : (
          <h2 className="font-semibold">{titulo}</h2>
        )}
        {(aberta || !recolher) && extra}
      </div>
      <div id={id ? `${id}-corpo` : undefined} hidden={!aberta}>{children}</div>
    </section>
  );
}

type Referencia = { km: number | null; combustivel: number | null; itens: ItemChecklist[]; avarias: Avaria[]; pertences?: Pertence[] | null };

export function EditorChecklist({
  checklist, fotosIniciais, fotosEntrada = [], clienteNome, placa, atendimentoId, entrada = null, avariasAnteriores = [],
  linkInicial = null, kmAnterior = null, responsavelNome = "",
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
  /** Quem está fazendo o check-list (nome sugerido para a assinatura da oficina). */
  responsavelNome?: string;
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
  const [vista, setVista] = useState<VistaCarro>("cima");
  const [novoPertence, setNovoPertence] = useState("");
  const [orcando, setOrcando] = useState<number | null>(null);
  const [assinadoPor, setAssinadoPor] = useState(clienteNome);
  const [finalizando, iniciarFinalizacao] = useTransition();
  const [link, setLink] = useState<{ url: string; telefone: string | null } | null>(linkInicial ? { url: linkInicial, telefone: null } : null);
  const [gerandoLink, setGerandoLink] = useState(false);
  const router = useRouter();
  // Categorias de itens: só a primeira com pendência começa aberta; as outras mostram o resumo.
  const [abertas, setAbertas] = useState<Record<string, boolean>>(() => {
    const grupos = agruparPorCategoria(checklist.itens);
    const primeira = grupos.find(([, l]) => l.some((i) => !i.situacao))?.[0];
    return { video: false, ...Object.fromEntries(grupos.map(([c]) => [idCategoria(c), c === primeira])) };
  });
  const assinatura = useRef<AssinaturaHandle>(null);
  const assinaturaOficina = useRef<AssinaturaHandle>(null);
  const [nomeOficina, setNomeOficina] = useState(checklist.assinatura_oficina_nome ?? responsavelNome);
  const jaAssinadoOficina = Boolean(checklist.assinatura_oficina_dados);
  const primeiraRender = useRef(true);
  // Início do preenchimento: marcado no aparelho na primeira alteração (vale também sem internet).
  const inicio = useRef<string | null>(checklist.iniciado_em ?? null);
  const comInicio = (d: DadosChecklist): DadosChecklist => ({ ...d, iniciado_em: inicio.current });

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
      if (await lerRascunho(checklist.id).catch(() => undefined)) await salvarAgora(comInicio(dados), versaoLocal.current);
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
    inicio.current ??= new Date().toISOString();
    setStatus("pendente");
    const t = setTimeout(async () => {
      await guardarRascunho({ checklistId: checklist.id, dados: comInicio(dados), salvoEm: Date.now() }).catch(() => {});
      await salvarAgora(comInicio(dados), versao);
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
          const recuperado = rascunho.dados as DadosChecklist;
          inicio.current ??= recuperado.iniciado_em ?? null;
          setDados(recuperado);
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

  /** Abre a seção (se recolhida) e rola até ela. */
  function irPara(secao: string) {
    setAbertas((a) => (secao in a ? { ...a, [secao]: true } : a));
    setTimeout(() => document.getElementById(secao)?.scrollIntoView({ behavior: "smooth", block: "start" }), 40);
  }

  /** Categoria completa: recolhe e abre a próxima com pendência (ou leva às avarias). */
  function concluirCategoria(categoria: string, itens: DadosChecklist["itens"]) {
    const grupos = agruparPorCategoria(itens);
    const k = grupos.findIndex(([c]) => c === categoria);
    const proxima = [...grupos.slice(k + 1), ...grupos.slice(0, k)].find(([, l]) => l.some((i) => !i.situacao))?.[0];
    setAbertas((a) => ({ ...a, [idCategoria(categoria)]: false, ...(proxima ? { [idCategoria(proxima)]: true } : {}) }));
    setTimeout(() => document.getElementById(proxima ? idCategoria(proxima) : "avarias")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  /** Marca a situação de um item; se fechou a categoria com OK/Ausente, segue para a próxima. */
  function marcar(indice: number, situacao: SituacaoItem) {
    const categoria = dados.itens[indice].categoria;
    const faltam = (l: DadosChecklist["itens"]) => l.filter((i) => i.categoria === categoria && !i.situacao).length;
    const novos = dados.itens.map((i, k) => (k === indice ? { ...i, situacao } : i));
    alterarItem(indice, { situacao });
    if (faltam(dados.itens) > 0 && faltam(novos) === 0 && (situacao === "ok" || situacao === "ausente")) concluirCategoria(categoria, novos);
  }

  /** Marca OK (ou Presente) nos itens sem resposta; medições com limite ficam para medir. */
  const marcarOk = (itens: DadosChecklist["itens"], filtro: (i: DadosChecklist["itens"][number]) => boolean) => {
    const alvo = new Set(pendentesParaTudoOk(itens).filter((k) => filtro(itens[k])));
    return { novos: itens.map((i, k) => (alvo.has(k) ? { ...i, situacao: "ok" as const } : i)), quantos: alvo.size };
  };

  function restantesOk(categoria: string) {
    const { novos } = marcarOk(dados.itens, (i) => i.categoria === categoria);
    setDados((d) => ({ ...d, itens: novos }));
    if (novos.every((i) => i.categoria !== categoria || i.situacao)) concluirCategoria(categoria, novos);
  }

  function tudoOk() {
    const { novos, quantos } = marcarOk(dados.itens, () => true);
    if (!quantos || !confirm(`Marcar ${quantos} item(ns) ainda sem resposta como OK (acessórios como Presente)?`)) return;
    setDados((d) => ({ ...d, itens: novos }));
    setAbertas((a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, k.startsWith("cat-") ? false : v])));
    const proxima = pendenciasChecklist({ km: dados.km, fotosFaltando: faltandoPosicoes.length, itens: novos })[0]?.secao;
    setTimeout(() => irPara(proxima ?? "avarias"), 60);
  }
  /** Seleciona a avaria e mostra a vista em que ela foi marcada. */
  function selecionarAvaria(k: number) {
    setAvariaSelecionada(k);
    const a = dados.avarias[k];
    if (a) setVista(vistaDe(a));
  }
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
      const salvo = await salvarChecklist(checklist.id, comInicio(dados));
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

  /** Assinatura do responsável da oficina, se desenhada (opcional). */
  async function lerAssinaturaOficina(): Promise<{ nome: string; dados: string } | null | "erro"> {
    const quadro = assinaturaOficina.current;
    if (!quadro || quadro.vazia()) return null;
    if (nomeOficina.trim().length < 2) { setErro("Informe o nome do responsável da oficina."); return "erro"; }
    const blob = await quadro.paraBlob();
    if (!blob) return null;
    const dados = await new Promise<string>((ok, falha) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => falha(r.error);
      r.readAsDataURL(blob);
    });
    return { nome: nomeOficina.trim(), dados };
  }

  async function enviarParaAssinar() {
    setErro(null);
    if (!online) return setErro("Sem internet. Conecte-se para gerar o link de assinatura.");
    if (enviandoFotos > 0 || pendentes > 0) return setErro("Aguarde o envio das fotos terminar.");
    setGerandoLink(true);
    try {
      const oficina = await lerAssinaturaOficina();
      if (oficina === "erro") return;
      const r = await gerarLinkAssinatura(checklist.id, comInicio(dados), oficina);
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
        id: novoId(), x: a.x, y: a.y, tipo: a.tipo, descricao: a.descricao, preexistente: true, ...(a.vista ? { vista: a.vista } : {}),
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
    const alertaKm = avisoKm(dados.km, kmAnterior);
    if (alertaKm && !confirm(`Quilometragem: ${alertaKm}\n\nFinalizar mesmo assim?`)) {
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
      const oficina = await lerAssinaturaOficina();
      if (oficina === "erro") return;
      const r = await finalizarChecklist(checklist.id, comInicio(dados), { assinado_por: assinadoPor, assinatura_path: path }, oficina);
      if (r?.erro) setErro(r.erro);
    });
  }

  const resumo = resumoItens(dados.itens);
  const textoStatus = {
    salvo: "Salvo", pendente: "Salvando…", salvando: "Salvando…", erro: "Erro ao salvar",
    offline: "No aparelho",
  }[status];
  const video = fotosDe("video:volta").at(-1);
  const avulsas = fotos.filter((f) => !f.referencia);
  const obrigatorias = POSICOES_FOTO.filter((p) => p.obrigatoria);
  const grupos = agruparPorCategoria(dados.itens);
  const pendencias = pendenciasChecklist({ km: dados.km, fotosFaltando: faltandoPosicoes.length, itens: dados.itens });
  const paraTudoOk = pendentesParaTudoOk(dados.itens).length;
  const totalFotos = fotos.filter((f) => !f.referencia?.startsWith("video:")).length;
  const passos = resumo.total + 1 + (saida ? 0 : obrigatorias.length);
  const feitos = resumo.total - resumo.pendente + (dados.km != null ? 1 : 0) + (saida ? 0 : obrigatorias.length - faltandoPosicoes.length);
  const progresso = Math.round((feitos / Math.max(1, passos)) * 100);
  const alertaKm = avisoKm(dados.km, kmAnterior);
  const atalhos: { id: string; rotulo: string; feito: boolean; contagem?: string }[] = [
    { id: "entrada", rotulo: saida ? "Saída" : "Entrada", feito: dados.km != null },
    ...(saida ? [] : [{ id: "fotos-veiculo", rotulo: "Fotos", feito: faltandoPosicoes.length === 0, contagem: `${obrigatorias.length - faltandoPosicoes.length}/${obrigatorias.length}` }]),
    ...grupos.map(([c, l]) => {
      const f = l.filter((i) => i.situacao).length;
      return { id: idCategoria(c), rotulo: c, feito: f === l.length, contagem: `${f}/${l.length}` };
    }),
    { id: "avarias", rotulo: "Avarias", feito: false, contagem: dados.avarias.length ? String(dados.avarias.length) : undefined },
    { id: "pertences", rotulo: "Pertences", feito: false, contagem: dados.pertences.length ? String(dados.pertences.length) : undefined },
    { id: "assinatura", rotulo: "Assinatura", feito: false },
  ];

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_18rem] xl:items-start xl:gap-6">
    <div className="flex min-w-0 flex-col gap-4 pb-24 md:pb-0">
      <div className="sticky top-[57px] z-10 -mx-4 border-b border-slate-200 bg-slate-50/95 px-4 pb-2 pt-2 backdrop-blur md:top-0 md:mx-0 md:rounded-lg md:border">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-semibold tabular-nums">
            {resumo.total - resumo.pendente}/{resumo.total} itens
            <span className="font-normal text-slate-500"> · {dados.avarias.length} {dados.avarias.length === 1 ? "avaria" : "avarias"} · {totalFotos} {totalFotos === 1 ? "foto" : "fotos"}</span>
          </span>
          <span aria-live="polite" className={cx("shrink-0 font-medium", status === "erro" ? "text-red-700" : status === "salvo" ? "text-green-700" : "text-slate-500")}>
            {enviandoFotos > 0 ? `Enviando ${enviandoFotos}…` : textoStatus}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Progresso do check-list" aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100}>
          <div className={cx("h-full rounded-full transition-[width] duration-300", progresso === 100 ? "bg-green-600" : "bg-marca-600")} style={{ width: `${progresso}%` }} />
        </div>
        <nav aria-label="Seções do check-list" className="-mx-4 mt-2 flex gap-1.5 xl:hidden overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:px-0">
          {atalhos.map((t) => (
            <button
              key={t.id} type="button" onClick={() => irPara(t.id)}
              className={cx(
                "inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium",
                t.feito ? "border-green-200 bg-green-50 text-green-800" : "border-slate-300 bg-white text-slate-700",
              )}
            >
              {t.feito ? <span aria-hidden>✓</span> : t.contagem && <span className="tabular-nums text-slate-500">{t.contagem}</span>}
              {t.rotulo}
            </button>
          ))}
        </nav>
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
              aria-describedby={alertaKm ? "km-aviso" : undefined}
              className={cx("min-h-11 rounded-lg border px-3 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-marca-500 sm:max-w-xs", alertaKm ? "border-amber-500" : "border-slate-300")}
            />
            {alertaKm && <p id="km-aviso" role="status" className="text-sm font-medium text-amber-700">⚠ {alertaKm}</p>}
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
          <span className={cx("text-xs font-semibold", faltandoPosicoes.length ? "text-amber-700" : "text-green-700")}>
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
                    {SILHUETA_FOTO[p.id] ? (
                      <span className="relative flex w-full flex-1 items-center justify-center">
                        <SilhuetaVista vista={SILHUETA_FOTO[p.id]!} className="max-h-16 w-[85%]" />
                        <Icone nome="camera" className="absolute bottom-0 right-0 h-5 w-5" />
                      </span>
                    ) : (
                      <Icone nome="camera" className="h-7 w-7" />
                    )}
                    <span>{p.rotulo}{p.obrigatoria && !saida && " *"}</span>
                    <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={`Foto: ${p.rotulo}`}
                      onChange={(e) => { enviarFotos(e.target.files, `slot:${p.id}`); e.target.value = ""; }} />
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </Secao>

      <Secao
        id="video" titulo="Vídeo da volta no carro" extra={<span className="text-xs text-slate-500">opcional · até 1 min</span>}
        recolher={{ aberta: abertas.video || !!video, alternar: () => setAbertas((a) => ({ ...a, video: !(a.video || !!video) })), resumo: video ? "✓ Vídeo registrado" : "Opcional: filme a volta no carro" }}
      >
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

      {grupos.map(([categoria, itens]) => {
        const feitosCat = itens.filter((i) => i.situacao).length;
        const idCat = idCategoria(categoria);
        const problemas = itens.filter((i) => i.situacao === "atencao" || i.situacao === "avaria").length;
        return (
          <Secao
            key={categoria}
            id={idCat}
            titulo={categoria}
            recolher={{
              aberta: !!abertas[idCat],
              alternar: () => setAbertas((a) => ({ ...a, [idCat]: !a[idCat] })),
              resumo: feitosCat === itens.length
                ? `✓ ${itens.length} verificados${problemas ? ` · ${problemas} com atenção ou problema` : ""}`
                : `${feitosCat} de ${itens.length} verificados`,
            }}
            extra={
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs tabular-nums text-slate-500">{feitosCat}/{itens.length}</span>
                {feitosCat < itens.length && (
                  <button
                    type="button"
                    onClick={() => restantesOk(categoria)}
                    className="botao-3d botao-3d-claro inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-lg border border-green-200 bg-white px-2.5 text-xs font-semibold text-green-700 hover:bg-green-50"
                  >
                    <span aria-hidden>✓</span> Resto OK
                  </button>
                )}
              </div>
            }
          >
            <ul className="divide-y divide-slate-100">
              {itens.map((i) => {
                const ref = `item:${i.indice}`;
                const comProblema = i.situacao === "avaria" || i.situacao === "atencao";
                return (
                  <li key={i.indice} className={cx("-mx-4 border-l-4 py-2.5 pl-3 pr-4 sm:-mx-5 sm:pl-4 sm:pr-5", i.situacao ? BORDA_LINHA[i.situacao] : "border-l-transparent")}>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-sm font-medium">
                        {i.item}
                        {(() => {
                          const e = itemEntrada.get(`${i.categoria}\u0000${i.item}`);
                          if (!saida || !e || !e.situacao) return null;
                          return (
                            <span className={cx("block text-xs font-normal", e.situacao === "ok" ? "text-slate-500" : "text-amber-700")}>
                              Na entrada: {rotuloSituacao(e.situacao, e)}{e.valor != null ? ` · ${e.valor.toLocaleString("pt-BR")} ${e.medida?.unidade ?? ""}` : ""}{e.obs ? ` — ${e.obs}` : ""}
                            </span>
                          );
                        })()}
                      </span>
                      <div className={cx("grid gap-1.5", GRADE_BOTOES[botoesDe(i).length])} role="group" aria-label={i.item}>
                        {botoesDe(i).map((b) => (
                          <button
                            key={b.valor}
                            type="button"
                            aria-pressed={i.situacao === b.valor}
                            onClick={() => marcar(i.indice, i.situacao === b.valor ? null : b.valor)}
                            className={cx(
                              "botao-3d inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border px-1 text-xs font-semibold sm:text-sm",
                              i.situacao === b.valor ? `botao-3d-primario ${ATIVO[b.valor]}` : `botao-3d-claro bg-white ${PARADO[b.valor]}`,
                            )}
                          >
                            <span aria-hidden className="text-sm leading-none">{ICONE_SITUACAO[b.valor]}</span>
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
                              // Sem limites (ex.: calibragem): medir já conta como verificado.
                              const auto = situacaoPorMedida(valor, i.medida) ?? (valor != null && !i.situacao ? "ok" : null);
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

      <Secao id="avarias" titulo="Avarias na lataria">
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
          <div>
            <div role="tablist" aria-label="Vista do carro" className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
              {VISTAS.map((v) => {
                const n = dados.avarias.filter((a) => vistaDe(a) === v.id).length;
                return (
                  <button
                    key={v.id} type="button" role="tab" aria-selected={vista === v.id} onClick={() => setVista(v.id)}
                    className={cx(
                      "inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold",
                      vista === v.id ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-700",
                    )}
                  >
                    {v.rotulo}
                    {n > 0 && <span className={cx("rounded-full px-1.5 text-[10px]", vista === v.id ? "bg-white/25" : "bg-slate-100")}>{n}</span>}
                  </button>
                );
              })}
            </div>
            <MapaCarro
              vista={vista}
              avarias={dados.avarias}
              referencia={saida ? entrada?.avarias ?? [] : []}
              destaque={avariaSelecionada}
              onMarcar={(x, y) => {
                setDados((d) => ({ ...d, avarias: [...d.avarias, { id: novoId(), x, y, tipo: "risco", descricao: "", ...(vista !== "cima" ? { vista } : {}) }] }));
                setAvariaSelecionada(dados.avarias.length);
              }}
            />
            <p className="mt-2 text-center text-xs text-slate-500">
              Use as vistas para marcar amassados em portas, para-choques e laterais com precisão.
            </p>
          </div>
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
                      onFocus={() => selecionarAvaria(k)}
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
                  <button type="button" onClick={() => selecionarAvaria(k)} className="mt-1 pl-7 text-left text-xs text-slate-500 hover:underline">
                    {regiaoAvaria(a.x, a.y, a.vista)}{vistaDe(a) !== vista ? ` · ver na vista ${VISTAS.find((v) => v.id === vistaDe(a))?.rotulo.toLowerCase()}` : ""}
                  </button>
                  <div className="mt-2 flex gap-1.5">
                    <input
                      aria-label={`Descrição da avaria ${k + 1}`}
                      placeholder={a.tipo === "faltando" ? "Qual peça está faltando?" : a.tipo === "observacao" ? "O que observou (ex.: adesivo, película)" : "Descrição (opcional)"}
                      value={a.descricao}
                      maxLength={200}
                      onFocus={() => selecionarAvaria(k)}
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

      <Secao id="pertences" titulo={saida ? "Conferência de pertences" : "Pertences do cliente"}>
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

      <Secao id="assinatura" titulo="Assinaturas">
        <p className="mb-3 text-sm text-slate-600">
          {saida
            ? "Mostre o check-list ao cliente. Ao assinar, ele confirma que recebeu o veículo no estado registrado."
            : "Mostre o check-list ao cliente. Ao assinar, ele concorda com o estado do veículo registrado."}
          {" "}Depois de assinado, o check-list não pode mais ser alterado.
        </p>
        <details className="mb-4 rounded-lg border border-slate-200 bg-white p-3" open={jaAssinadoOficina || undefined}>
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">
            Responsável pela oficina <span className="font-normal text-slate-500">(opcional{jaAssinadoOficina ? " · já assinado" : ""})</span>
          </summary>
          <p className="mb-2 mt-2 text-xs text-slate-600">
            Quem conferiu o veículo assina junto com o cliente. Se for mandar o link, assine antes de enviar.
          </p>
          {jaAssinadoOficina && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={checklist.assinatura_oficina_dados!} alt="Assinatura já registrada do responsável" className="mb-2 h-16 rounded border border-slate-200 bg-white object-contain" />
          )}
          <label htmlFor="nome_oficina" className="mb-1 block text-sm font-medium text-slate-700">Nome do responsável</label>
          <input id="nome_oficina" value={nomeOficina} onChange={(e) => setNomeOficina(e.target.value)} maxLength={120}
            className="mb-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm" />
          <CampoAssinatura ref={assinaturaOficina} />
          {jaAssinadoOficina && <p className="mt-1 text-xs text-slate-500">Assine de novo só se quiser trocar a assinatura acima.</p>}
        </details>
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
          <label htmlFor="assinado_por" className="text-sm font-medium text-slate-700">Cliente: nome de quem assina</label>
          <input id="assinado_por" value={assinadoPor} onChange={(e) => setAssinadoPor(e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 px-3 text-base sm:text-sm" />
        </div>
        <CampoAssinatura ref={assinatura} />
        {resumo.pendente > 0 && (
          <p className="mt-3 text-sm text-amber-700">Atenção: {resumo.pendente} item(ns) não verificados.</p>
        )}
        {faltandoPosicoes.length > 0 && (
          <p className="mt-1 text-sm text-amber-700">Faltam fotos: {faltandoPosicoes.map((p) => p.rotulo).join(", ")}.</p>
        )}
        <Botao type="button" onClick={finalizar} disabled={finalizando} className="mt-4 w-full">
          {finalizando ? "Finalizando…" : "Finalizar check-list"}
        </Botao>
      </Secao>

      {/* Rodapé fixo: o que falta (tocável) e o próximo passo. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-10px_24px_-14px_rgb(15_23_42/0.35)] backdrop-blur md:sticky md:rounded-xl md:border md:pb-2 xl:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            {pendencias.length ? (
              <>
                <p className="text-xs font-semibold text-amber-700">Falta{pendencias.length > 1 ? "m" : ""}</p>
                <div className="-mx-1 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]">
                  {paraTudoOk > 0 && (
                    <button type="button" onClick={tudoOk}
                      className="inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-green-300 bg-green-50 px-2.5 text-xs font-semibold text-green-800">
                      <span aria-hidden>✓</span> Tudo OK no que falta ({paraTudoOk})
                    </button>
                  )}
                  {pendencias.map((p) => (
                    <button key={p.secao} type="button" onClick={() => irPara(p.secao)}
                      className="inline-flex min-h-8 shrink-0 items-center whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 text-xs font-medium text-amber-800">
                      {p.texto}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm font-semibold text-green-700">✓ Tudo verificado</p>
            )}
          </div>
          <Botao type="button" className="shrink-0" onClick={() => irPara(pendencias[0]?.secao ?? "assinatura")}>
            {pendencias.length ? "Próximo" : "Assinar"}
          </Botao>
        </div>
      </div>
    </div>

    {/* Computador: resumo fixo ao lado dos itens. */}
    <aside aria-label="Resumo do check-list" className="hidden xl:sticky xl:top-6 xl:flex xl:flex-col xl:gap-3">
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-semibold text-slate-800">Progresso</p>
          <p className="text-2xl font-bold tabular-nums text-marca-700">{progresso}%</p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
          <div className={cx("h-full rounded-full transition-[width] duration-300", progresso === 100 ? "bg-green-600" : "bg-marca-600")} style={{ width: `${progresso}%` }} />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          {[
            { r: "OK", n: resumo.ok, c: "text-green-700 bg-green-50" },
            { r: "Atenção", n: resumo.atencao, c: "text-amber-700 bg-amber-50" },
            { r: "Problema", n: resumo.avaria, c: "text-red-700 bg-red-50" },
            { r: "Faltam", n: resumo.pendente, c: "text-slate-700 bg-slate-100" },
          ].map((x) => (
            <div key={x.r} className={cx("rounded-lg px-2.5 py-1.5", x.c)}>
              <dt className="text-xs font-medium">{x.r}</dt>
              <dd className="text-lg font-bold tabular-nums">{x.n}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-slate-600">
          {saida ? "" : `Fotos obrigatórias ${obrigatorias.length - faltandoPosicoes.length}/${obrigatorias.length} · `}
          {totalFotos} {totalFotos === 1 ? "foto" : "fotos"} · {dados.avarias.length} {dados.avarias.length === 1 ? "avaria" : "avarias"}
        </p>
      </div>

      <nav aria-label="Seções do check-list" className="rounded-xl border border-slate-200 bg-white p-2">
        {atalhos.map((t) => (
          <button key={t.id} type="button" onClick={() => irPara(t.id)}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-slate-50">
            <span className={cx("truncate", t.feito ? "text-green-800" : "text-slate-700")}>{t.feito && <span aria-hidden>✓ </span>}{t.rotulo}</span>
            {t.contagem && <span className="shrink-0 text-xs tabular-nums text-slate-500">{t.contagem}</span>}
          </button>
        ))}
      </nav>

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        {pendencias.length ? (
          <>
            <p className="mb-1.5 text-xs font-semibold text-amber-700">Falta{pendencias.length > 1 ? "m" : ""}</p>
            <div className="flex flex-wrap gap-1">
              {pendencias.map((p) => (
                <button key={p.secao} type="button" onClick={() => irPara(p.secao)}
                  className="inline-flex min-h-8 items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 text-xs font-medium text-amber-800">
                  {p.texto}
                </button>
              ))}
            </div>
            {paraTudoOk > 0 && (
              <button type="button" onClick={tudoOk}
                className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-lg border border-green-300 bg-green-50 px-2.5 text-sm font-semibold text-green-800">
                <span aria-hidden>✓</span> Tudo OK no que falta ({paraTudoOk})
              </button>
            )}
          </>
        ) : (
          <p className="text-sm font-semibold text-green-700">✓ Tudo verificado</p>
        )}
        <Botao type="button" className="mt-3 w-full" onClick={() => irPara(pendencias[0]?.secao ?? "assinatura")}>
          {pendencias.length ? "Ir para o próximo" : "Ir para as assinaturas"}
        </Botao>
      </div>
    </aside>
    </div>
  );
}