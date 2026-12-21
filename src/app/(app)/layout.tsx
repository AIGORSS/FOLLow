import { exigirPerfil } from "@/lib/sessao";
import { agendarEmails } from "@/lib/notificacoes-email";
import { agendarPush, chavePublicaPush } from "@/lib/push";
import { NOMES_PAPEIS } from "@/lib/tipos";
import { permissoesDe, rotasSemPermissao } from "@/lib/permissoes";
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
import { FaixaDemo } from "@/components/faixa-demo";
import { Logo } from "@/components/marca";
import { ComoUsar } from "@/components/como-usar";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { perfil, supabase, suporte } = await exigirPerfil();
  // Atalho para liberar oficinas novas: só aparece para quem administra a plataforma.
  const [{ data: ehAdmin }, licenca, { data: avisos }, , { data: precisa2fa }] = await Promise.all([
    supabase.rpc("eh_admin_plataforma"),
    minhaLicenca(),
    suporte ? Promise.resolve({ data: [] }) : supabase.rpc("avisos_para_mim"),
    // Uso do app (saúde da oficina no painel da plataforma). No modo suporte não conta.
    suporte ? null : supabase.rpc("registrar_acesso"),
    // Administrador da plataforma que ainda não passou pela segunda etapa também vê o atalho
    // (o painel pede para ativar a verificação ou digitar o código).
    supabase.rpc("plataforma_precisa_2fa"),
  ]);
  const adminPlataforma = ehAdmin === true || precisa2fa != null;
  const ocultos = [...rotasOcultas(licenca), ...rotasSemPermissao(permissoesDe(perfil))];
  // Envia e-mails de aviso que ficaram pendentes (ex.: aprovação feita pelo cliente no link).
  await agendarEmails();
  agendarPush();
  const chavePush = chavePublicaPush();
  const oficina = perfil.oficinas?.nome ?? "Oficina";

  return (
    <div className="min-h-dvh md:pl-60">
      {suporte && <FaixaSuporte suporte={suporte} />}
      {perfil.oficinas?.demo && <FaixaDemo papel={perfil.papel} expiraEm={perfil.oficinas.demo_expira_em} />}
      <RegistrarServiceWorker />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto bg-[#111827] p-4 md:flex">
        <p className="mb-1 px-3 text-2xl">
          <Logo claro />
        </p>
        <div className="mb-6 flex items-center justify-between gap-2 pl-3">
          <p className="truncate text-xs text-[#9ca3af]">{oficina}</p>
          <div className="-my-2"><Sino escuro chavePush={chavePush} /></div>
        </div>
        <BotaoPaleta className="mb-4 flex min-h-10 items-center justify-between gap-2 rounded-lg border border-[#374151] bg-[#1f2937] px-3 text-left text-sm text-[#9ca3af] hover:text-white">
          <span className="truncate">Buscar…</span>
          <kbd className="whitespace-nowrap rounded border border-[#4b5563] px-1.5 text-xs">Ctrl K</kbd>
        </BotaoPaleta>
        <ComoUsar papel={perfil.papel} className="-mt-2 mb-3 flex min-h-9 items-center gap-2 rounded-lg px-3 text-left text-sm text-[#9ca3af] hover:bg-[#1f2937] hover:text-white">
          <IconeAjuda />
          Como usar esta tela
        </ComoUsar>
        <NavLateral papel={perfil.papel} ocultos={ocultos} />
        {adminPlataforma === true && (
          <Link href="/plataforma" className="mt-2 flex min-h-10 items-center rounded-lg border border-dashed border-[#4b5563] px-3 text-sm font-semibold text-[#93c5fd] hover:bg-[#1f2937]">
            Gerenciar plataforma
          </Link>
        )}
        <div className="mt-auto border-t border-[#1f2937] px-3 pt-4">
          <p className="truncate text-sm font-medium text-white">{perfil.nome}</p>
          <p className="text-xs text-[#9ca3af]">{NOMES_PAPEIS[perfil.papel]}</p>
          <details className="mt-3 group">
            <summary className="cursor-pointer list-none text-xs font-semibold text-[#d1d5db] hover:text-white">Aparência ▾</summary>
            <div className="mt-2"><PreferenciasAparencia escuroFixo /></div>
          </details>
          <div className="mt-3 flex gap-4">
            <Link href="/seguranca" className="text-xs font-semibold text-[#d1d5db] hover:text-white">Segurança da conta</Link>
            <form action={sair}>
              <button className="text-xs font-semibold text-[#d1d5db] hover:text-white">Sair</button>
            </form>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="min-w-0">
          <p className="text-lg leading-none">
            <Logo />
          </p>
          <p className="truncate text-xs text-slate-500">{oficina}</p>
        </div>
        <div className="flex items-center">
        <ComoUsar papel={perfil.papel} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100">
          <span className="sr-only">Como usar esta tela</span>
          <IconeAjuda className="h-6 w-6" />
        </ComoUsar>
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
      <PaletaComandos papel={perfil.papel} ocultos={ocultos} />
      <Toasts />
    </div>
  );
}

function IconeAjuda({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
      <path d="M10 8.8v6.4l5.2-3.2z" />
    </svg>
  );
}
