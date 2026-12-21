import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { obterSessao } from "@/lib/sessao";
import { AbasPlataforma } from "./abas";
import { Logo } from "@/components/marca";

/** Painel do dono da plataforma: separado do app das oficinas. */
export default async function LayoutPlataforma({ children }: { children: ReactNode }) {
  const { supabase, perfil } = await obterSessao();
  const { data: admin } = await supabase.rpc("eh_admin_plataforma");
  if (!admin) {
    // Administrador sem a verificação em duas etapas: ativar ou digitar o código antes de entrar.
    const { data: precisa } = await supabase.rpc("plataforma_precisa_2fa");
    if (precisa === "ativar") redirect("/seguranca?para=plataforma");
    if (precisa === "verificar") redirect("/verificar?proximo=/plataforma");
    notFound();
  }
  const [{ data: resumo }, { data: listaAlertas }] = await Promise.all([
    supabase.rpc("plataforma_resumo"),
    supabase.rpc("plataforma_alertas_listar"),
  ]);
  const alertas = Array.isArray(listaAlertas) ? listaAlertas.length : 0;
  const pedidos = Number((resumo as { pedidos?: number } | null)?.pedidos ?? 0);
  const cobrar = Number((resumo as { cobrar?: number } | null)?.cobrar ?? 0);

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 pt-4">
          <Link href="/plataforma" className="flex items-center gap-2 text-xl">
            <Logo /> <span className="font-semibold tracking-tight text-slate-500">· plataforma</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/seguranca" className="text-sm font-semibold text-slate-600 hover:text-slate-900">Minha conta</Link>
            {perfil?.ativo && (
              <Link href="/" className="text-sm font-semibold text-slate-600 hover:text-slate-900">Ir para o app da oficina →</Link>
            )}
          </div>
        </div>
        <AbasPlataforma pedidos={pedidos} cobrar={cobrar} alertas={alertas} />
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
