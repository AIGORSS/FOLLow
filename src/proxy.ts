import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // api/limpeza e api/rotina: tarefas agendadas, autenticadas por CRON_SECRET (sem sessão).
    "/((?!api/limpeza|api/rotina|sw\\.js|ocr/|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
