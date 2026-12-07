import { exigirPerfil } from "@/lib/sessao";
import { agendarEmails } from "@/lib/notificacoes-email";
import { NOMES_PAPEIS } from "@/lib/tipos";
import { NavInferior, NavLateral } from "@/components/navegacao";
import { Toasts } from "@/components/toast";
import { RegistrarServiceWorker } from "@/components/service-worker";
import Link from "next/link";
import { sair } from "../(auth)/actions";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { perfil } = await exigirPerfil();
  // Envia e-mails de aviso que ficaram pendentes (ex.: aprovação feita pelo cliente no link).
  await agendarEmails();
  const oficina = perfil.oficinas?.nome ?? "Oficina";

  return (
    <div className="min-h-dvh md:pl-60">
      <RegistrarServiceWorker />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-[#0f172a] p-4 md:flex">
        <p className="mb-1 px-3 text-2xl font-extrabold tracking-tight text-white">
          FOL<span className="text-marca-500">Low</span>
        </p>
        <p className="mb-6 truncate px-3 text-xs text-[#94a3b8]">{oficina}</p>
        <NavLateral papel={perfil.papel} />
        <div className="mt-auto border-t border-[#1e293b] px-3 pt-4">
          <p className="truncate text-sm font-medium text-white">{perfil.nome}</p>
          <p className="text-xs text-[#94a3b8]">{NOMES_PAPEIS[perfil.papel]}</p>
          <form action={sair}>
            <button className="mt-3 text-xs font-semibold text-[#cbd5e1] hover:text-white">Sair</button>
          </form>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-none tracking-tight">
            FOL<span className="text-marca-600">Low</span>
          </p>
          <p className="truncate text-xs text-slate-500">{oficina}</p>
        </div>
        <Link
          href="/buscar"
          aria-label="Buscar placa, cliente ou telefone"
          className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
            <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" />
          </svg>
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 md:px-8 md:pb-10 md:pt-10">{children}</main>
      <NavInferior papel={perfil.papel} nome={perfil.nome} papelNome={NOMES_PAPEIS[perfil.papel]} oficina={oficina} sair={sair} />
      <Toasts />
    </div>
  );
}
