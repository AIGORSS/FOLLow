"use client";
import { useMemo, useRef, useState } from "react";
import { FROTA_BRASIL, marcaFrota, normalizarNome, versaoDoModelo } from "@/lib/frota-brasil";
import { anoDaFipe } from "@/lib/placa";
import { logoMarca, marcaCurta, modeloBase } from "@/lib/veiculo-modelo";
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

const GRUPO_FROTA = "Mais comuns no Brasil";
const GRUPO_FIPE = "Outros (tabela FIPE)";

/**
 * Marca → modelo → versão. As marcas e modelos mais comuns da frota brasileira aparecem na hora
 * (lista local); a tabela FIPE completa (gratuita) completa a lista e traz as versões com motor,
 * combustível e anos. Os campos continuam livres: dá para digitar o que não estiver na lista.
 */
export function CamposMarcaModelo({
  marca, modelo, versao, onMarca, onModelo, onVersao, erros, comVersao = true, aoEscolherVersao,
}: {
  marca: string; modelo: string; versao?: string;
  onMarca: (v: string) => void; onModelo: (v: string) => void; onVersao?: (v: string) => void;
  erros?: { marca?: string; modelo?: string; versao?: string };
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

  const opcoesVersao = useMemo<OpcaoSugestao[]>(() => {
    if (!modelo.trim()) return [];
    let r = versoes.filter((v) => versaoDoModelo(v.name, modelo));
    if (!r.length) {
      const termos = normalizarNome(modelo).split(" ").filter(Boolean);
      r = versoes.filter((v) => { const n = normalizarNome(v.name); return termos.every((t) => n.includes(t)); });
    }
    const vistos = new Set<string>();
    return r
      .filter((v) => { const k = normalizarNome(v.name); if (vistos.has(k)) return false; vistos.add(k); return true; })
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }))
      .map((v) => ({ valor: v.name }));
  }, [modelo, versoes]);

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

/** Marca e modelo com sugestões, com o estado guardado aqui (para formulários simples). */
export function MarcaModeloSimples({ marcaInicial, modeloInicial, erros }: {
  marcaInicial?: string | null; modeloInicial?: string | null; erros?: { marca?: string; modelo?: string };
}) {
  const [marca, setMarca] = useState(marcaInicial ?? "");
  const [modelo, setModelo] = useState(modeloInicial ?? "");
  return <CamposMarcaModelo marca={marca} modelo={modelo} onMarca={setMarca} onModelo={setModelo} erros={erros} comVersao={false} />;
}
