"use client";
import { useMemo, useRef, useState } from "react";
import { FROTA_BRASIL, marcaFrota, normalizarNome, versaoDoModelo } from "@/lib/frota-brasil";
import { anoDaFipe } from "@/lib/placa";
import { combustivelDe, logoMarca, marcaCurta, modeloBase, motorizacaoDe } from "@/lib/veiculo-modelo";
import { LogoMarca } from "./logo-marca";
import { CampoSugestoes, type OpcaoSugestao } from "./campo-sugestoes";

type ItemFipe = { code: string; name: string };
export type InfoVersao = { anos: number[]; combustivelAno: Map<number, string> };

async function carregarFipe(params: string): Promise<ItemFipe[]> {
  try {
    const r = await fetch(`/api/fipe${params}`);
    return r.ok ? ((await r.json()) as ItemFipe[]) : [];
  } catch {
    return [];
  }
}

/** Código FIPE da marca digitada ("Volkswagen" → item "VW - VolksWagen"). */
function acharMarcaFipe(itens: ItemFipe[], nome: string): ItemFipe | undefined {
  const n = normalizarNome(nome);
  if (!n) return undefined;
  const nomes = new Set([n, ...(marcaFrota(nome) ? [marcaFrota(nome)!.marca, ...(marcaFrota(nome)!.fipe ?? [])].map(normalizarNome) : [])]);
  return itens.find((i) => nomes.has(normalizarNome(i.name)) || nomes.has(normalizarNome(marcaCurta(i.name))));
}

/** Motores mais comuns no Brasil, quando a FIPE não ajuda. */
const MOTORES_COMUNS = ["1.0", "1.0 Turbo", "1.3", "1.4", "1.5", "1.6", "1.8", "2.0", "2.0 Turbo", "2.2", "2.4", "2.8", "3.0", "Elétrico"];

const GRUPO_FROTA = "Mais comuns no Brasil";
const GRUPO_FIPE = "Outros (tabela FIPE)";

/**
 * Marca → modelo → versão. As marcas e modelos mais comuns da frota brasileira aparecem na hora
 * (lista local); a tabela FIPE completa (gratuita) completa a lista e traz as versões com motor,
 * combustível e anos. Os campos continuam livres: dá para digitar o que não estiver na lista.
 */
export function CamposMarcaModelo({
  marca, modelo, versao, motorizacao, onMarca, onModelo, onVersao, onMotorizacao, erros, comVersao = true, aoEscolherVersao,
}: {
  marca: string; modelo: string; versao?: string; motorizacao?: string;
  onMarca: (v: string) => void; onModelo: (v: string) => void; onVersao?: (v: string) => void;
  /** Com este, mostra o campo Motorização (entre Modelo e Versão), com os motores do modelo na FIPE. */
  onMotorizacao?: (v: string) => void;
  erros?: { marca?: string; modelo?: string; versao?: string; motorizacao?: string };
  comVersao?: boolean;
  aoEscolherVersao?: (nome: string, info: InfoVersao | null) => void;
}) {
  const [marcasFipe, setMarcasFipe] = useState<ItemFipe[]>([]);
  const [versoes, setVersoes] = useState<ItemFipe[]>([]);
  const [carregando, setCarregando] = useState(false);
  const cache = useRef(new Map<string, Promise<ItemFipe[]>>());
  const marcaCodigo = useRef<string | null>(null);

  const pedir = (params: string) => {
    if (!cache.current.has(params)) cache.current.set(params, carregarFipe(params));
    return cache.current.get(params)!;
  };
  async function listaMarcas() {
    const m = await pedir("");
    setMarcasFipe(m);
    return m;
  }
  /** Carrega as versões da marca na FIPE (uma vez por marca). */
  async function carregarMarca(nome: string) {
    const item = acharMarcaFipe(await listaMarcas(), nome);
    if (!item) { marcaCodigo.current = null; setVersoes([]); return; }
    if (item.code === marcaCodigo.current) return;
    marcaCodigo.current = item.code;
    setCarregando(true);
    setVersoes(await pedir(`?marca=${item.code}`));
    setCarregando(false);
  }
  async function escolherVersao(nome: string) {
    const item = versoes.find((v) => normalizarNome(v.name) === normalizarNome(nome));
    if (!item || !marcaCodigo.current) { aoEscolherVersao?.(nome, null); return; }
    const anos = await pedir(`?marca=${marcaCodigo.current}&modelo=${item.code}`);
    aoEscolherVersao?.(nome, {
      anos: [...new Set(anos.map((a) => anoDaFipe(a.name)).filter((a): a is number => a !== null))].sort((a, b) => b - a),
      // "2018 Gasolina": o combustível do ano ajuda quando o nome da versão não diz "Flex".
      combustivelAno: new Map(anos.map((a) => [anoDaFipe(a.name) ?? 0, a.name.replace(/^\S+\s*/, "")] as [number, string])),
    });
  }

  const opcoesMarca = useMemo<OpcaoSugestao[]>(() => {
    const vistos = new Set<string>();
    const r: OpcaoSugestao[] = [];
    for (const m of FROTA_BRASIL) {
      vistos.add(normalizarNome(m.marca));
      for (const f of m.fipe ?? []) vistos.add(normalizarNome(f));
      r.push({ valor: m.marca, grupo: GRUPO_FROTA, icone: <LogoMarca marca={m.marca} tamanho="sm" /> });
    }
    const outras = marcasFipe
      .map((i) => marcaCurta(i.name))
      .filter((n) => { const k = normalizarNome(n); if (vistos.has(k)) return false; vistos.add(k); return true; })
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
    for (const n of outras) r.push({ valor: n, grupo: GRUPO_FIPE, icone: <LogoMarca marca={n} tamanho="sm" /> });
    return r;
  }, [marcasFipe]);

  const opcoesModelo = useMemo<OpcaoSugestao[]>(() => {
    const frota = marcaFrota(marca)?.modelos ?? [];
    const vistos = new Set(frota.map(normalizarNome));
    const r: OpcaoSugestao[] = frota.map((m) => ({ valor: m, grupo: GRUPO_FROTA }));
    const daFipe: string[] = [];
    for (const v of versoes) {
      const base = modeloBase(v.name);
      const k = normalizarNome(base);
      // Já está entre os comuns (ou é uma versão dele): não repete.
      if (!k || vistos.has(k) || frota.some((f) => versaoDoModelo(base, f))) continue;
      vistos.add(k);
      daFipe.push(base);
    }
    daFipe.sort((a, b) => a.localeCompare(b, "pt-BR"));
    for (const m of daFipe) r.push({ valor: m, grupo: r.length ? GRUPO_FIPE : undefined });
    return r;
  }, [marca, versoes]);

  const versoesDoModelo = useMemo<ItemFipe[]>(() => {
    if (!modelo.trim()) return [];
    let r = versoes.filter((v) => versaoDoModelo(v.name, modelo));
    if (!r.length) {
      const termos = normalizarNome(modelo).split(" ").filter(Boolean);
      r = versoes.filter((v) => { const n = normalizarNome(v.name); return termos.every((t) => n.includes(t)); });
    }
    const vistos = new Set<string>();
    return r
      .filter((v) => { const k = normalizarNome(v.name); if (vistos.has(k)) return false; vistos.add(k); return true; })
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
  }, [modelo, versoes]);

  /** Motores do modelo na FIPE (com quantas versões cada), depois os mais comuns em geral. */
  const opcoesMotor = useMemo<OpcaoSugestao[]>(() => {
    const conta = new Map<string, number>();
    for (const v of versoesDoModelo) {
      const m = motorizacaoDe(v.name);
      if (m) conta.set(m, (conta.get(m) ?? 0) + 1);
    }
    const doModelo = [...conta.keys()].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
    const r: OpcaoSugestao[] = doModelo.map((m) => ({
      valor: m, grupo: `Motores do ${modelo.trim()}`, detalhe: `${conta.get(m)} ${conta.get(m) === 1 ? "versão" : "versões"}`,
    }));
    for (const m of MOTORES_COMUNS) if (!conta.has(m)) r.push({ valor: m, grupo: doModelo.length ? "Outros" : undefined });
    return r;
  }, [versoesDoModelo, modelo]);

  const motorEscolhido = motorizacao && opcoesMotor.some((o) => o.detalhe && o.valor === motorizacao) ? motorizacao : null;
  const opcoesVersao = useMemo<OpcaoSugestao[]>(() => versoesDoModelo
    .filter((v) => !motorEscolhido || motorizacaoDe(v.name) === motorEscolhido)
    .map((v) => ({ valor: v.name })), [versoesDoModelo, motorEscolhido]);

  return (
    <>
      <CampoSugestoes
        rotulo="Marca" name="marca" value={marca} maxLength={60} placeholder="Escolha ou digite a marca"
        opcoes={opcoesMarca} erro={erros?.marca} prefixo={logoMarca(marca) ? <LogoMarca marca={marca} tamanho="sm" /> : undefined}
        onFocus={() => { void listaMarcas(); }}
        onChange={onMarca}
        onEscolher={(v) => { void carregarMarca(v); }}
      />
      <CampoSugestoes
        rotulo="Modelo" name="modelo" value={modelo} maxLength={60}
        placeholder={marca.trim() ? "Escolha ou digite o modelo" : "Escolha a marca primeiro"}
        opcoes={opcoesModelo} erro={erros?.modelo} carregando={carregando && opcoesModelo.length === 0}
        onFocus={() => { if (marca.trim()) void carregarMarca(marca); }}
        onChange={(v) => {
          onModelo(v);
          if (versao && onVersao && !versaoDoModelo(versao, v)) onVersao("");
        }}
      />
      {onMotorizacao && (
        <CampoSugestoes
          rotulo="Motorização" name="motorizacao" value={motorizacao ?? ""} maxLength={40}
          placeholder={modelo.trim() ? "Escolha ou digite o motor" : "Ex.: 1.0 Turbo"}
          dica={motorEscolhido ? "A lista de versões mostra só as deste motor" : "Pela tabela FIPE, conforme o modelo"}
          opcoes={opcoesMotor} erro={erros?.motorizacao} carregando={carregando && modelo.trim() !== ""}
          onFocus={() => { if (marca.trim()) void carregarMarca(marca); }}
          onChange={(m) => {
            onMotorizacao(m);
            if (versao && onVersao && motorizacaoDe(versao) && motorizacaoDe(versao) !== m) onVersao("");
          }}
        />
      )}
      {comVersao && onVersao && (
        <CampoSugestoes
          rotulo="Versão" name="versao" value={versao ?? ""} maxLength={80}
          placeholder={modelo.trim() ? "Ex.: LT 1.0 Turbo (opcional)" : "Escolha o modelo primeiro"}
          dica="Pela tabela FIPE: escolher a versão preenche motorização, combustível e anos"
          opcoes={opcoesVersao} erro={erros?.versao} carregando={carregando}
          onFocus={() => { if (marca.trim()) void carregarMarca(marca); }}
          onChange={onVersao}
          onEscolher={(v) => { void escolherVersao(v); }}
        />
      )}
    </>
  );
}

/**
 * Marca → modelo → motorização → versão com o estado guardado aqui (para formulários simples, como o
 * novo atendimento). Escolher a versão preenche o motor (se vazio) e o combustível (campo oculto).
 */
export function MarcaModeloSimples({ marcaInicial, modeloInicial, motorizacaoInicial, versaoInicial, combustivelInicial, erros }: {
  marcaInicial?: string | null; modeloInicial?: string | null; motorizacaoInicial?: string | null;
  versaoInicial?: string | null; combustivelInicial?: string | null;
  erros?: { marca?: string; modelo?: string; motorizacao?: string; versao?: string };
}) {
  const [marca, setMarca] = useState(marcaInicial ?? "");
  const [modelo, setModelo] = useState(modeloInicial ?? "");
  const [motor, setMotor] = useState(motorizacaoInicial ?? "");
  const [versao, setVersao] = useState(versaoInicial ?? "");
  const [combustivel, setCombustivel] = useState(combustivelInicial ?? "");
  return (
    <>
      <CamposMarcaModelo
        marca={marca} modelo={modelo} motorizacao={motor} versao={versao}
        onMarca={setMarca} onModelo={setModelo} onMotorizacao={setMotor}
        onVersao={(v) => { setVersao(v); if (!v) setCombustivel(""); }}
        erros={erros}
        aoEscolherVersao={(nome, info) => {
          const m = motorizacaoDe(nome);
          if (m && !motor) setMotor(m);
          const tipos = info ? [...new Set(info.combustivelAno.values())] : [];
          setCombustivel(combustivelDe(nome, tipos.length === 1 ? tipos[0] : null) ?? "");
        }}
      />
      <input type="hidden" name="combustivel" value={combustivel} />
    </>
  );
}
