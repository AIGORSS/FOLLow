import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { Alerta, Cartao, Etiqueta } from "@/components/ui";
import { resolverAlerta } from "./actions";
import { ultimoBackup } from "@/lib/backup";
import { asaasProducao } from "@/lib/asaas";
import { BotaoWebhookAsaas } from "./asaas";

export const metadata: Metadata = { title: "Plataforma · segurança" };

type Alerta = {
  id: number; tipo: "erro" | "login" | "seguranca"; titulo: string; detalhe: string | null; ocorrencias: number;
  primeiro_em: string; ultimo_em: string; resolvido_em: string | null;
};

const quando = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const TIPOS = {
  erro: { rotulo: "Erro no site", cor: "laranja" },
  login: { rotulo: "Login", cor: "vermelho" },
  seguranca: { rotulo: "Segurança", cor: "cinza" },
} as const;

/** O que o servidor tem configurado (só diz se existe; nunca mostra valores). */
function configuracoes() {
  const tem = (n: string) => Boolean(process.env[n]?.trim());
  return [
    { nome: "Rotinas agendadas (CRON_SECRET)", ok: tem("CRON_SECRET"), efeito: "resumo diário, lembretes de revisão, limpeza e privacidade" },
    { nome: "E-mail (RESEND_API_KEY e EMAIL_REMETENTE)", ok: tem("RESEND_API_KEY") && tem("EMAIL_REMETENTE"), efeito: "convites, resumos, lembretes e estes alertas por e-mail" },
    { nome: "Chave do servidor (SUPABASE_SECRET_KEY)", ok: tem("SUPABASE_SECRET_KEY"), efeito: "demonstração, agenda online, alertas e pausa de login" },
    { nome: `Pagamentos Asaas (${asaasProducao() ? "produção" : "testes"})`, ok: tem("ASAAS_API_KEY") && tem("ASAAS_WEBHOOK_TOKEN"), efeito: "botão Pagar da oficina, cobrança automática e renovação sozinha" },
    { nome: "Backup diário (BACKUP_SENHA e Vercel Blob)", ok: tem("BACKUP_SENHA") && tem("BLOB_READ_WRITE_TOKEN"), efeito: "cópia cifrada do banco todo dia, guardada por 30 dias" },
    { nome: "Proteção contra robôs (Vercel BotID)", ok: process.env.VERCEL === "1", efeito: "login, cadastro, demonstração e agenda online" },
  ];
}

export default async function PaginaSegurancaPlataforma({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const resolvidos = (await searchParams).ver === "resolvidos";
  const { supabase } = await obterSessao();
  const { data, error } = await supabase.rpc("plataforma_alertas_listar", { p_resolvidos: resolvidos });
  const alertas = (data ?? []) as Alerta[];
  const backup = await ultimoBackup();

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Segurança</h1>
            <p className="mt-1 text-sm text-slate-600">Erros do site, senhas erradas em excesso e eventos de segurança. Repetidos somam no mesmo alerta.</p>
          </div>
          <Link href={resolvidos ? "/plataforma/seguranca" : "/plataforma/seguranca?ver=resolvidos"} className="text-sm font-semibold text-marca-700 hover:underline">
            {resolvidos ? "Ver abertos" : "Ver resolvidos"}
          </Link>
        </div>
        {error && <Alerta>{error.message}</Alerta>}
        {alertas.length === 0 ? (
          <Cartao><p className="text-sm text-slate-600">{resolvidos ? "Nenhum alerta resolvido nos últimos 90 dias." : "Nenhum alerta aberto. Tudo tranquilo."}</p></Cartao>
        ) : (
          <ul className="flex flex-col gap-3">
            {alertas.map((a) => (
              <li key={a.id}>
                <Cartao>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Etiqueta cor={TIPOS[a.tipo].cor}>{TIPOS[a.tipo].rotulo}</Etiqueta>
                        <span className="font-semibold">{a.titulo}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {a.ocorrencias}× · primeira {quando(a.primeiro_em)} · última {quando(a.ultimo_em)}
                        {a.resolvido_em && ` · resolvido ${quando(a.resolvido_em)}`}
                      </p>
                    </div>
                    {!a.resolvido_em && (
                      <form action={resolverAlerta.bind(null, a.id)}>
                        <button className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Resolvido</button>
                      </form>
                    )}
                  </div>
                  {a.detalhe && <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs whitespace-pre-wrap text-slate-700">{a.detalhe}</pre>}
                </Cartao>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <Cartao>
          <h2 className="font-semibold">Configuração do servidor</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {configuracoes().map((c) => (
              <li key={c.nome} className="flex gap-2 text-sm">
                <span aria-hidden className={c.ok ? "text-green-600" : "text-red-600"}>{c.ok ? "●" : "○"}</span>
                <div>
                  <p className="font-medium">{c.nome} <span className="sr-only">{c.ok ? "configurado" : "falta configurar"}</span></p>
                  <p className="text-xs text-slate-500">{c.ok ? "Configurado" : "Falta configurar"} · {c.efeito}</p>
                </div>
              </li>
            ))}
          </ul>
          {process.env.ASAAS_API_KEY?.trim() && <BotaoWebhookAsaas />}
        </Cartao>
        <Cartao>
          <h2 className="font-semibold">Backup do banco</h2>
          <p className="mt-2 text-sm text-slate-600">
            {backup
              ? `Última cópia: ${backup.dia.split("-").reverse().join("/")} (${backup.tamanhoKB.toLocaleString("pt-BR")} KB) · ${backup.total} guardadas`
              : "Nenhuma cópia guardada ainda."}
          </p>
          <p className="mt-2 text-xs text-slate-500">Como restaurar: <code>docs/autosyn/BACKUP.md</code></p>
        </Cartao>
        <Cartao>
          <h2 className="font-semibold">Em caso de incidente</h2>
          <p className="mt-2 text-sm text-slate-600">
            Siga o plano em <code className="text-xs">docs/autosyn/PLANO-DE-INCIDENTE.md</code>: conter, avaliar o que vazou e,
            se houver risco aos titulares, avisar a ANPD e as oficinas em até 3 dias úteis.
          </p>
        </Cartao>
      </div>
    </div>
  );
}
