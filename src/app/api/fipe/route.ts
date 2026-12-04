import { NextResponse, type NextRequest } from "next/server";

/**
 * Catálogo FIPE gratuito (marcas, modelos e anos de carros) para sugerir no cadastro de veículo.
 * Passa pelo servidor com cache de 1 dia: a API pública tem limite diário de pedidos.
 * Só para quem está logado (o proxy redireciona os demais).
 */
const BASE = "https://fipe.parallelum.com.br/api/v2/cars/brands";
const UM_DIA = 86400;
const codigo = /^\d{1,6}$/;

type Item = { code: string; name: string };

async function buscar(url: string): Promise<Item[] | null> {
  try {
    const r = await fetch(url, { next: { revalidate: UM_DIA }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const dados = (await r.json()) as unknown;
    return Array.isArray(dados) ? (dados as Item[]).filter((i) => i && typeof i.code === "string" && typeof i.name === "string") : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const marca = request.nextUrl.searchParams.get("marca");
  const modelo = request.nextUrl.searchParams.get("modelo");
  if ((marca && !codigo.test(marca)) || (modelo && !codigo.test(modelo)) || (modelo && !marca)) {
    return NextResponse.json({ erro: "Parâmetros inválidos." }, { status: 400 });
  }
  const url = modelo ? `${BASE}/${marca}/models/${modelo}/years` : marca ? `${BASE}/${marca}/models` : BASE;
  const itens = await buscar(url);
  if (!itens) return NextResponse.json({ erro: "Catálogo FIPE indisponível." }, { status: 503 });
  return NextResponse.json(itens, { headers: { "Cache-Control": "private, max-age=3600" } });
}
