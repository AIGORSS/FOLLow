import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/** Endereços antigos que passam a apontar para o atual (links já enviados continuam funcionando). */
const ENDERECOS_ANTIGOS: Record<string, string> = { "fol-low.vercel.app": "autosyn.vercel.app" };

export async function proxy(request: NextRequest) {
  const novo = ENDERECOS_ANTIGOS[request.headers.get("host") ?? ""];
  if (novo) {
    const url = new URL(request.nextUrl.pathname + request.nextUrl.search, `https://${novo}`);
    return NextResponse.redirect(url, 308);
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    // api/limpeza e api/rotina: tarefas agendadas, autenticadas por CRON_SECRET (sem sessão).
    "/((?!api/limpeza|api/rotina|sw\\.js|ocr/|ajuda/|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
