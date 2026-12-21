import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ROTAS_PUBLICAS = ["/apresentacao", "/agendar", "/entrar", "/cadastro", "/auth", "/c", "/o", "/a", "/ag", "/assinar", "/privacidade", "/planos", "/demo"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // Não coloque código entre createServerClient e getClaims().
  const { data } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims);
  const caminho = request.nextUrl.pathname;
  const publica = ROTAS_PUBLICAS.some(
    (r) => caminho === r || caminho.startsWith(`${r}/`),
  );

  // Visitante sem login na página inicial vê a apresentação (o endereço continua sendo "/").
  if (!logado && caminho === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/apresentacao";
    return NextResponse.rewrite(url);
  }

  if (!logado && !publica) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    // Depois de entrar, volta para a página pedida (ex.: link de /plataforma no e-mail).
    if (caminho !== "/") url.searchParams.set("proximo", caminho);
    return NextResponse.redirect(url);
  }

  return response;
}
