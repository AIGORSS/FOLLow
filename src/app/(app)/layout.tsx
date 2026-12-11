import { exigirPerfil } from "@/lib/sessao";
import { agendarEmails } from "@/lib/notificacoes-email";
import { agendarPush, chavePublicaPush } from "@/lib/push";
import { NOMES_PAPEIS } from "@/lib/tipos";
import { NavInferior, NavLateral } from "@/components/navegacao";
import { Toasts } from "@/components/toast";
import { RegistrarServiceWorker } from "@/components/service-worker";
import { PreferenciasAparencia } from "@/components/aparencia";
import { Sino } from "@/components/sino";
import { BotaoPaleta, PaletaComandos } from "@/components/paleta";
import { Principal } from "@/components/principal";
import Link from "next/link";
import { sair } from "../(auth)/actions";
import { minhaLicenca, rotasOcultas } from "@/lib/licenca-servidor";
import { FaixaLicenca } from "@/components/licenca/faixa-licenca";
import { AvisosPlataforma, type AvisoPlataforma } from "@/components/avisos-plataforma";
import { FaixaSuporte } from "@/components/faixa-suporte";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { perfil, supabase, suporte } = await exigirPerfil();
  // Atalho para liberar oficinas novas: só aparece para quem administra a plataforma.
  const [{ data: adminPlataforma }, licenca, { data: avisos }] = await Promise.all([
    supabase.rpc("eh_admin_plataforma"),
    minhaLicenca(),
    suporte ? Promise.resolve({ data: [] }) : supabase.rpc("avisos_para_mim"),
    // Uso do app (saúde da oficina no painel da plataforma). No modo suporte não conta.
    suporte ? null : supabase.rpc("registrar_acesso"),
  ]);
  const ocultos = rotasOcultas(licenca);
  // Envia e-mails de aviso que ficaram pendentes (ex.: aprovação feita pelo cliente no link).
  await agendarEmails();
  agendarPush();
  const chavePush = chavePublicaPush();
  const oficina = perfil.oficinas?.nome ?? "Oficina";

  return (
    <div className="min-h-dvh md:pl-60">
      {suporte && <FaixaSuporte suporte={suporte} />}
      <RegistrarServiceWorker />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto bg-[#0f172a] p-4 md:flex">
        <p className="mb-1 px-3 text-2xl font-extrabold tracking-tight text-white">
          Auto<span className="text-marca-500">Syn</span>
        </p>
        <div className="mb-6 flex items-center justify-between gap-2 pl-3">
          <p className="truncate text-xs text-[#94a3b8]">{oficina}</p>
          <div className="-my-2"><Sino escuro chavePush={chavePush} /></div>
        </div>
        <BotaoPaleta className="mb-4 flex min-h-10 items-center justify-between gap-2 rounded-lg border border-[#334155] bg-[#1e293b] px-3 text-left text-sm text-[#94a3b8] hover:text-white">
          <span className="truncate">Buscar…</span>
          <kbd className="whitespace-nowrap rounded border border-[#475569] px-1.5 text-xs">Ctrl K</kbd>
        </BotaoPaleta>
        <NavLateral papel={perfil.papel} ocultos={ocultos} />
        {adminPlataforma === true && (
          <Link href="/plataforma" className="mt-2 flex min-h-10 items-center rounded-lg border border-dashed border-[#475569] px-3 text-sm font-semibold text-[#fdba74] hover:bg-[#1e293b]">
            Gerenciar plataforma
          </Link>
        )}
        <div className="mt-auto border-t border-[#1e293b] px-3 pt-4">
          <p className="truncate text-sm font-medium text-white">{perfil.nome}</p>
          <p className="text-xs text-[#94a3b8]">{NOMES_PAPEIS[perfil.papel]}</p>
          <details className="mt-3 group">
            <summary className="cursor-pointer list-none text-xs font-semibold text-[#cbd5e1] hover:text-white">Aparência ▾</summary>
            <div className="mt-2"><PreferenciasAparencia escuroFixo /></div>
          </details>
          <form action={sair}>
            <button className="mt-3 text-xs font-semibold text-[#cbd5e1] hover:text-white">Sair</button>
          </form>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-none tracking-tight">
            Auto<span className="text-marca-600">Syn</span>
          </p>
          <p className="truncate text-xs text-slate-500">{oficina}</p>
        </div>
        <div className="flex items-center">
        <Sino chavePush={chavePush} />
        <BotaoPaleta
          className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
        >
          <span className="sr-only">Buscar placa, cliente ou telefone</span>
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
            <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" />
          </svg>
        </BotaoPaleta>
        </div>
      </header>

      <FaixaLicenca licenca={licenca} admin={perfil.papel === "admin"} />
      <AvisosPlataforma avisos={(avisos ?? []) as AvisoPlataforma[]} />
      <Principal>{children}</Principal>
      <NavInferior papel={perfil.papel} nome={perfil.nome} papelNome={NOMES_PAPEIS[perfil.papel]} oficina={oficina} sair={sair} plataforma={adminPlataforma === true} ocultos={ocultos} />
      <PaletaComandos papel={perfil.papel} />
      <Toasts />
    </div>
  );
}
