import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { Alerta, Cartao, Etiqueta, CabecalhoPainel } from "@/components/ui";
import { FormAdmin, RemoverAdmin } from "../gestao-forms";

export const metadata: Metadata = { title: "Plataforma · equipe e auditoria" };

type Admin = { email: string; desde: string; conta_criada: boolean; confirmado: boolean; ultimo_login: string | null; sou_eu: boolean };
type Registro = { em: string; autor_email: string | null; acao: string; detalhe: string; oficina_id: string | null; oficina_nome: string | null };

const quando = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const ACOES: Record<string, string> = {
  plano: "Plano", cupom: "Cupom", aviso: "Aviso", administrador: "Administrador", regras: "Regras", encerramento: "Encerramento",
  licenca: "Licença", pagamento: "Pagamento", bloqueio: "Bloqueio", nota: "Anotação", preco: "Preço", cobranca: "Cobrança",
  suporte: "Suporte", exportacao: "Exportação", acesso: "Acesso", indicacao: "Indicação", estado: "Situação",
};

export default async function PaginaEquipe({ searchParams }: { searchParams: Promise<{ acao?: string }> }) {
  const p = await searchParams;
  const { supabase } = await obterSessao();
  const [{ data: a, error }, { data: r }] = await Promise.all([
    supabase.rpc("plataforma_admins_lista"),
    supabase.rpc("plataforma_auditoria_lista", { p_limite: 300 }),
  ]);
  const admins = (a ?? []) as Admin[];
  const todos = (r ?? []) as Registro[];
  const acoes = [...new Set(todos.map((x) => x.acao))].sort();
  const registros = p.acao ? todos.filter((x) => x.acao === p.acao) : todos;

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Equipe da plataforma</h1>
          <p className="mt-1 text-sm text-slate-600">Quem pode acessar este painel.</p>
        </div>
        {error && <Alerta>{error.message}</Alerta>}
        <Cartao>
          <ul className="flex flex-col divide-y divide-slate-100">
            {admins.map((x) => (
              <li key={x.email} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="break-all font-medium">{x.email}{x.sou_eu && <span className="ml-1 text-xs text-slate-500">(você)</span>}</p>
                  <p className="text-xs text-slate-500">
                    {!x.conta_criada ? "ainda não criou a conta" : !x.confirmado ? "não confirmou o e-mail" : x.ultimo_login ? `último login ${quando(x.ultimo_login)}` : "nunca entrou"}
                  </p>
                </div>
                {!x.sou_eu && <RemoverAdmin email={x.email} />}
              </li>
            ))}
          </ul>
          <div className="mt-3 border-t border-slate-100 pt-3"><FormAdmin /></div>
        </Cartao>
      </div>

      <section className="flex flex-col gap-3 lg:col-span-3">
        <CabecalhoPainel titulo="Auditoria" icone="nota" tom="grafite" className="mb-0" />
        <p className="-mt-2 text-sm text-slate-600">Tudo o que foi feito neste painel, por quem e quando.</p>
        <nav className="flex flex-wrap gap-1.5" aria-label="Filtrar por tipo">
          <Link href="/plataforma/equipe" className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${!p.acao ? "border-marca-600 bg-marca-50 text-marca-700" : "border-slate-300 bg-white"}`}>Tudo</Link>
          {acoes.map((x) => (
            <Link key={x} href={`/plataforma/equipe?acao=${encodeURIComponent(x)}`}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${p.acao === x ? "border-marca-600 bg-marca-50 text-marca-700" : "border-slate-300 bg-white"}`}>
              {ACOES[x] ?? x}
            </Link>
          ))}
        </nav>
        <Cartao className="!p-0">
          {registros.length === 0 ? <p className="p-4 text-sm text-slate-500">Nada registrado.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {registros.map((x, i) => (
                <li key={i} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Etiqueta>{ACOES[x.acao] ?? x.acao}</Etiqueta>
                    {x.oficina_id && x.oficina_nome && (
                      <Link href={`/plataforma/oficinas/${x.oficina_id}`} className="font-semibold hover:underline">{x.oficina_nome}</Link>
                    )}
                  </div>
                  <p className="mt-1">{x.detalhe}</p>
                  <p className="text-xs text-slate-500">{quando(x.em)} · {x.autor_email ?? "sistema"}</p>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </section>
    </div>
  );
}
