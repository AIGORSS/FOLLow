import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { obterSessao } from "@/lib/sessao";
import { AbasPlataforma } from "./abas";

/** Painel do dono da plataforma: separado do app das oficinas. */
export default async function LayoutPlataforma({ children }: { children: ReactNode }) {
  const { supabase, perfil } = await obterSessao();
  const { data: admin } = await supabase.rpc("eh_admin_plataforma");
  if (!admin) notFound();
  const { data: resumo } = await supabase.rpc("plataforma_resumo");
  const pedidos = Number((resumo as { pedidos?: number } | null)?.pedidos ?? 0);
  const cobrar = Number((resumo as { cobrar?: number } | null)?.cobrar ?? 0);

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-4">
          <Link href="/plataforma" className="text-xl font-extrabold tracking-tight">
            Auto<span className="text-marca-600">Syn</span> <span className="font-semibold text-slate-500">· plataforma</span>
          </Link>
          {perfil?.ativo && (
            <Link href="/" className="text-sm font-semibold text-slate-600 hover:text-slate-900">Ir para o app da oficina →</Link>
          )}
        </div>
        <AbasPlataforma pedidos={pedidos} cobrar={cobrar} />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
