import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Catálogo FIPE gratuito (marcas, modelos e anos de carros) para sugerir no cadastro de veículo.
 * A API pública tem limite diário de pedidos, então cada lista fica guardada no banco
 * (tabela fipe_catalogo, compartilhada entre as oficinas) por 30 dias. Se a FIPE recusar,
 * usa a última lista guardada, mesmo que antiga.
 * Só para quem está logado (o proxy redireciona os demais).
 */
const BASE = "https://fipe.parallelum.com.br/api/v2/cars/brands";
const VALIDADE_MS = 30 * 86_400_000;
const codigo = /^\d{1,6}$/;

type Item = { code: string; name: string };

async function buscar(url: string): Promise<Item[] | null> {
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const dados = (await r.json()) as unknown;
    return Array.isArray(dados)
      ? (dados as Item[])
          .filter((i) => i && typeof i.code === "string" && typeof i.name === "string" && i.code.length <= 20 && i.name.length <= 120)
          .map((i) => ({ code: i.code, name: i.name }))
          .slice(0, 3000)
      : null;
  } catch {
    return null;
  }
}

const resposta = (itens: Item[]) => NextResponse.json(itens, { headers: { "Cache-Control": "private, max-age=3600" } });

export async function GET(request: NextRequest) {
  const marca = request.nextUrl.searchParams.get("marca");
  const modelo = request.nextUrl.searchParams.get("modelo");
  if ((marca && !codigo.test(marca)) || (modelo && !codigo.test(modelo)) || (modelo && !marca)) {
    return NextResponse.json({ erro: "Parâmetros inválidos." }, { status: 400 });
  }
  const caminho = modelo ? `${marca}/${modelo}` : marca ?? "";
  const url = modelo ? `${BASE}/${marca}/models/${modelo}/years` : marca ? `${BASE}/${marca}/models` : BASE;

  const supabase = await createClient();
  const { data: guardado } = await supabase.from("fipe_catalogo").select("itens, atualizado_em").eq("caminho", caminho).maybeSingle();
  if (guardado && Date.now() - new Date(guardado.atualizado_em).getTime() < VALIDADE_MS) {
    return resposta(guardado.itens as Item[]);
  }

  const itens = await buscar(url);
  if (itens && itens.length > 0) {
    // Guardar é só um atalho para as próximas vezes: se falhar, a lista é entregue assim mesmo.
    await supabase.rpc("guardar_fipe", { p_caminho: caminho, p_itens: itens });
    return resposta(itens);
  }
  if (guardado) return resposta(guardado.itens as Item[]);
  if (itens) return resposta(itens);
  return NextResponse.json({ erro: "Catálogo FIPE indisponível." }, { status: 503 });
}
