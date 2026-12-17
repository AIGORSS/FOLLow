import type { SupabaseClient } from "@supabase/supabase-js";
import { chaveModelo, marcaCurta, modeloBase } from "@/lib/veiculo-modelo";

/** Foto mostrada no cartão do veículo: a do próprio carro (check-list) ou a do modelo (Wikimedia). */
export type FotoVeiculo =
  | { origem: "checklist"; url: string; em: string }
  | { origem: "modelo"; url: string; pagina: string; credito: string | null; licenca: string | null };

/** Modelo sem foto guardada: o navegador busca na Wikipédia e salva (ver foto-modelo.tsx). */
export type ModeloSemFoto = { chave: string; marca: string; modelo: string };

type VeiculoBase = { id: string; marca: string | null; modelo: string | null };

/**
 * Para cada veículo: foto "Frente" do check-list de entrada mais recente; se não houver,
 * a foto de referência do modelo. Também devolve os modelos que ainda não foram buscados.
 */
export async function carregarFotosVeiculos(supabase: SupabaseClient, veiculos: VeiculoBase[]) {
  const fotos = new Map<string, FotoVeiculo>();
  const buscar = new Map<string, ModeloSemFoto>();
  if (veiculos.length === 0) return { fotos, buscar };
  const ids = veiculos.map((v) => v.id);

  const { data: frentes } = await supabase
    .from("checklist_fotos")
    .select("path, created_at, checklists!inner(tipo, atendimentos!inner(veiculo_id))")
    .eq("referencia", "slot:frente")
    .eq("checklists.tipo", "entrada")
    .in("checklists.atendimentos.veiculo_id", ids)
    .order("created_at", { ascending: false })
    .limit(Math.min(ids.length * 3, 300));
  const porVeiculo = new Map<string, { path: string; created_at: string }>();
  for (const f of (frentes ?? []) as unknown as { path: string; created_at: string; checklists: { atendimentos: { veiculo_id: string } } }[]) {
    const v = f.checklists?.atendimentos?.veiculo_id;
    if (v && !porVeiculo.has(v)) porVeiculo.set(v, f);
  }
  if (porVeiculo.size) {
    const caminhos = [...porVeiculo.values()].map((f) => f.path);
    const { data: assinadas } = await supabase.storage.from("checklists").createSignedUrls(caminhos, 3600);
    for (const [v, f] of porVeiculo) {
      const url = assinadas?.find((a) => a.path === f.path)?.signedUrl;
      if (url) fotos.set(v, { origem: "checklist", url, em: f.created_at });
    }
  }

  const chaves = new Map<string, string>();
  for (const v of veiculos) {
    if (fotos.has(v.id)) continue;
    const c = chaveModelo(v.marca, v.modelo);
    if (c) chaves.set(v.id, c);
  }
  if (chaves.size) {
    const { data: modelos } = await supabase
      .from("modelos_veiculo")
      .select("chave, imagem_url, imagem_pagina, imagem_credito, imagem_licenca, buscado_em, tentar_de_novo_em")
      .in("chave", [...new Set(chaves.values())]);
    const porChave = new Map((modelos ?? []).map((m) => [m.chave as string, m]));
    const limite = Date.now() - 30 * 86400_000;
    for (const v of veiculos) {
      const c = chaves.get(v.id);
      if (!c) continue;
      const m = porChave.get(c);
      if (m?.imagem_url && m.imagem_pagina) {
        fotos.set(v.id, { origem: "modelo", url: m.imagem_url, pagina: m.imagem_pagina, credito: m.imagem_credito, licenca: m.imagem_licenca });
      } else if (!m || (m.tentar_de_novo_em
        // A Wikipédia recusou a última busca: espera o prazo anotado antes de tentar de novo.
        ? new Date(m.tentar_de_novo_em).getTime() < Date.now()
        : new Date(m.buscado_em).getTime() < limite)) {
        buscar.set(c, { chave: c, marca: marcaCurta(v.marca ?? ""), modelo: modeloBase(v.modelo) });
      }
    }
  }
  return { fotos, buscar };
}
