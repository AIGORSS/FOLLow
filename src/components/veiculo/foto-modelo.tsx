"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { escolherArtigo, lerImagemCommons, type FotoWiki } from "@/lib/veiculo-modelo";
import type { ModeloSemFoto } from "@/lib/veiculo-foto";
import { adiarFotoModelo, salvarFotoModelo } from "@/app/(app)/veiculos/actions";

const CABECALHO = { "Api-User-Agent": "AutoSyn/1.0 (https://autosyn.vercel.app; gestao de oficinas)" };

async function json(url: string): Promise<unknown> {
  const r = await fetch(url, { headers: CABECALHO, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Busca a foto do modelo na Wikipédia (português e depois inglês), só com imagens livres do Commons. */
export async function buscarFotoWikipedia(marca: string, modelo: string): Promise<FotoWiki | null> {
  for (const lingua of ["pt", "en"]) {
    const busca = await json(
      `https://${lingua}.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=0&gsrlimit=6` +
      `&gsrsearch=${encodeURIComponent(`${marca} ${modelo}`)}&prop=pageimages&piprop=name`,
    );
    const escolha = escolherArtigo(busca, marca, modelo);
    if (!escolha) continue;
    const info = await json(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url|extmetadata` +
      `&iiurlwidth=800&iiextmetadatafilter=Artist|LicenseShortName&titles=${encodeURIComponent(`File:${escolha.arquivo}`)}`,
    );
    const foto = lerImagemCommons(info, escolha.artigo);
    if (foto) return foto;
  }
  return null;
}

/**
 * Busca, no navegador, as fotos dos modelos que ainda não têm uma guardada e salva no banco
 * (uma vez por modelo, para todas as oficinas). Não mostra nada; recarrega a página ao terminar.
 */
export function BuscarFotosModelos({ modelos }: { modelos: ModeloSemFoto[] }) {
  const router = useRouter();
  const feito = useRef(false);
  const chave = modelos.map((m) => m.chave).join(",");
  useEffect(() => {
    if (feito.current || !chave) return;
    feito.current = true;
    let ativo = true;
    (async () => {
      let salvou = false;
      for (const m of modelos.slice(0, 6)) {
        const marcador = `foto-modelo:${m.chave}`;
        try {
          if (sessionStorage.getItem(marcador)) continue;
          sessionStorage.setItem(marcador, "1");
        } catch { /* sem sessionStorage: tenta assim mesmo */ }
        let foto: FotoWiki | null = null;
        try {
          foto = await buscarFotoWikipedia(m.marca, m.modelo);
        } catch {
          // Wikipédia fora do ar ou limite de acesso: anota e só tenta de novo daqui a 3 dias.
          await adiarFotoModelo(m.marca, m.modelo).catch(() => {});
          continue;
        }
        const r = await salvarFotoModelo(m.marca, m.modelo, foto);
        if (!r.erro && foto) salvou = true;
      }
      if (ativo && salvou) router.refresh();
    })();
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  return null;
}
