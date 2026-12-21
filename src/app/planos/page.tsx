import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { moeda } from "@/lib/orcamento";
import { MODULOS } from "@/lib/licenca";
import { Logo } from "@/components/marca";

export const metadata: Metadata = {
  title: { absolute: "Planos e preços · AutoSyn" },
  description: "Planos do AutoSyn para oficinas mecânicas, com teste grátis. Check-list, orçamento pelo WhatsApp, OS, pátio e agenda.",
};

type PlanoPublico = {
  id: string; nome: string; descricao: string | null; preco_mensal: number; max_usuarios: number | null;
  max_atendimentos_mes: number | null; max_armazenamento_mb: number | null; modulos: string[]; destaque: boolean;
  dias_teste: number; desconto_anual_pct: number; desconto_semestral_pct: number;
};

const BASE = ["Check-list com fotos e assinatura", "Orçamento aprovado pelo WhatsApp", "Ordem de serviço e pátio", "Link para o cliente acompanhar"];
const limite = (v: number | null, um: string, varios: string) => (v == null ? `${varios} sem limite` : `Até ${v} ${v === 1 ? um : varios}`);

export default async function PaginaPlanos({ searchParams }: { searchParams: Promise<{ ind?: string }> }) {
  const { ind } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.rpc("planos_publicos");
  const planos = (data ?? []) as PlanoPublico[];
  const teste = planos[0]?.dias_teste ?? 0;
  const anual = Number(planos[0]?.desconto_anual_pct ?? 0);
  const semestral = Number(planos[0]?.desconto_semestral_pct ?? 0);
  const cadastro = ind && /^[A-Z0-9]{6,12}$/i.test(ind) ? `/cadastro?ind=${ind.toUpperCase()}` : "/cadastro";

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="bg-[#111827]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <Link href="/" className="alvo-toque text-2xl"><Logo claro /></Link>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <Link href="/demo" className="hidden min-h-11 items-center rounded-lg px-3 text-[#e2e8f0] min-[420px]:inline-flex sm:min-h-9 hover:bg-white/10">Demonstração</Link>
            <Link href="/entrar" className="inline-flex min-h-11 items-center rounded-lg px-3 text-[#e2e8f0] sm:min-h-9 hover:bg-white/10">Entrar</Link>
            <Link href={cadastro} className="inline-flex min-h-11 items-center rounded-lg bg-[#2563eb] px-3 text-white sm:min-h-9 hover:bg-[#1d4ed8]">Criar conta</Link>
          </nav>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-6 text-center">
          <h1 className="text-balance text-3xl font-extrabold text-white md:text-4xl">Planos para a sua oficina</h1>
          <p className="mx-auto mt-3 max-w-2xl text-[#cbd5e1]">
            {teste > 0 ? `Teste grátis por ${teste} dias, sem cartão. ` : ""}Depois, escolha o plano que cabe no tamanho da sua equipe.
            {anual > 0 ? ` Pagando o ano todo, ${String(anual).replace(".", ",")}% de desconto.` : ""}
          </p>
        </div>
      </header>

      <main className="mx-auto -mt-6 max-w-6xl px-4 pb-16">
        {planos.length === 0 ? (
          <p className="rounded-xl bg-white p-6 text-center text-slate-600 shadow-sm">Fale com a gente para conhecer os planos.</p>
        ) : (
          <ul className={`grid gap-4 ${planos.length >= 3 ? "md:grid-cols-3" : planos.length === 2 ? "md:grid-cols-2" : "mx-auto max-w-md"}`}>
            {planos.map((p) => (
              <li key={p.id} className={`relative flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${p.destaque ? "border-[#2563eb] ring-2 ring-[#2563eb]" : "border-slate-200"}`}>
                {p.destaque && <span className="absolute -top-3 left-6 rounded-full bg-[#2563eb] px-3 py-0.5 text-xs font-semibold text-white">Mais escolhido</span>}
                <h2 className="text-xl font-bold">{p.nome}</h2>
                {p.descricao && <p className="mt-1 text-sm text-slate-600">{p.descricao}</p>}
                <p className="mt-4 text-4xl font-extrabold tracking-tight">{moeda(p.preco_mensal)}<span className="text-base font-normal text-slate-500">/mês</span></p>
                {anual > 0 && p.preco_mensal > 0 && (
                  <p className="text-sm text-slate-600">ou {moeda(Math.round(p.preco_mensal * 12 * (1 - anual / 100) * 100) / 100)} por ano</p>
                )}
                <ul className="mt-5 flex-1 space-y-2 text-sm">
                  <li>👥 {limite(p.max_usuarios, "usuário", "usuários")}</li>
                  <li>🚗 {limite(p.max_atendimentos_mes, "atendimento por mês", "atendimentos por mês")}</li>
                  <li>📷 {p.max_armazenamento_mb == null ? "Fotos e vídeos sem limite" : `${Math.round((p.max_armazenamento_mb / 1024) * 10) / 10} GB de fotos e vídeos`}</li>
                  {BASE.map((b) => <li key={b}>✓ {b}</li>)}
                  {MODULOS.map((m) => (
                    <li key={m.valor} className={p.modulos.includes(m.valor) ? "" : "text-slate-400 line-through"}>
                      {p.modulos.includes(m.valor) ? "✓" : "✕"} {m.rotulo}
                    </li>
                  ))}
                </ul>
                <Link href={cadastro} className={`mt-6 flex min-h-12 items-center justify-center rounded-xl px-6 font-semibold ${p.destaque ? "bg-[#2563eb] text-white hover:bg-[#1d4ed8]" : "border border-slate-300 hover:bg-slate-50"}`}>
                  {teste > 0 ? "Começar teste grátis" : "Criar conta"}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 text-center text-sm text-slate-600">
          {semestral > 0 ? `Pagamento semestral com ${String(semestral).replace(".", ",")}% de desconto. ` : ""}
          Sem fidelidade: cancele quando quiser.
        </p>
        <p className="mt-2 text-center text-sm"><Link href="/" className="alvo-toque font-semibold text-marca-700 hover:underline">Conhecer o AutoSyn →</Link></p>
      </main>
    </div>
  );
}
