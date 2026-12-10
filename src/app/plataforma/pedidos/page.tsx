import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { emailsPlataforma } from "@/lib/acesso-email";
import { emailConfigurado } from "@/lib/notificacoes-email";
import { formatarTelefone } from "@/lib/validacao";
import { Alerta, Cartao, Etiqueta } from "@/components/ui";
import { DecidirAcesso } from "../decidir";

export const metadata: Metadata = { title: "Plataforma · pedidos de acesso" };

type Pedido = {
  oficina_id: string; oficina_nome: string; cidade: string | null; telefone: string | null; mensagem: string | null;
  responsavel_nome: string | null; responsavel_email: string | null; acesso: "em_analise" | "liberada" | "recusada";
  motivo: string | null; solicitado_em: string; decidido_em: string | null; usuarios: number;
};

const SITUACAO = {
  em_analise: { texto: "Em análise", cor: "laranja" },
  liberada: { texto: "Liberada", cor: "verde" },
  recusada: { texto: "Recusada", cor: "vermelho" },
} as const;

const data = (v: string) => new Date(v).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export default async function PaginaPedidos() {
  const { supabase } = await obterSessao();
  const { data: lista, error } = await supabase.rpc("solicitacoes_acesso");
  const pedidos = ((lista ?? []) as Pedido[]).filter((p) => p.acesso !== "liberada");
  const pendentes = pedidos.filter((p) => p.acesso === "em_analise");
  const avisoEmail = !emailConfigurado() || !emailsPlataforma().length;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-xl font-bold">Pedidos de acesso</h1>
      <p className="mt-1 text-sm text-slate-600">
        {pendentes.length === 0 ? "Nenhum pedido esperando." : `${pendentes.length} ${pendentes.length === 1 ? "pedido esperando" : "pedidos esperando"} liberação.`}
        {" "}Ao liberar, a oficina começa o período de teste no plano padrão. As oficinas liberadas ficam em{" "}
        <Link href="/plataforma/oficinas" className="font-semibold text-marca-700 hover:underline">Oficinas</Link>.
      </p>
      {avisoEmail && (
        <div className="mt-4">
          <Alerta tipo="info">
            O aviso por e-mail ainda não está ligado: configure RESEND_API_KEY, EMAIL_REMETENTE e PLATAFORMA_EMAIL na Vercel.
            Até lá, confira esta página e avise o responsável pelo WhatsApp.
          </Alerta>
        </div>
      )}
      {error && <div className="mt-4"><Alerta>{error.message}</Alerta></div>}

      <ul className="mt-6 flex flex-col gap-3">
        {pedidos.map((p) => (
          <li key={p.oficina_id}>
            <Cartao>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{p.oficina_nome}</p>
                  <p className="text-sm text-slate-600">{p.cidade ?? "Cidade não informada"} · pedido em {data(p.solicitado_em)}</p>
                </div>
                <Etiqueta cor={SITUACAO[p.acesso].cor}>{SITUACAO[p.acesso].texto}</Etiqueta>
              </div>
              <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                <div><dt className="inline text-slate-500">Responsável: </dt><dd className="inline">{p.responsavel_nome ?? "—"}</dd></div>
                <div className="min-w-0 break-words"><dt className="inline text-slate-500">E-mail: </dt><dd className="inline">{p.responsavel_email ?? "—"}</dd></div>
                <div>
                  <dt className="inline text-slate-500">WhatsApp: </dt>
                  <dd className="inline">
                    {p.telefone ? (
                      <a className="font-semibold text-marca-700 hover:underline" href={`https://wa.me/${p.telefone.length <= 11 ? "55" : ""}${p.telefone}`} target="_blank" rel="noopener noreferrer">
                        {formatarTelefone(p.telefone)}
                      </a>
                    ) : "—"}
                  </dd>
                </div>
                <div><dt className="inline text-slate-500">Usuários: </dt><dd className="inline">{p.usuarios}</dd></div>
              </dl>
              {p.mensagem && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm text-slate-700">{p.mensagem}</p>}
              {p.acesso === "recusada" && p.motivo && <p className="mt-2 text-sm text-slate-600">Motivo da recusa: {p.motivo}</p>}
              {p.decidido_em && p.acesso !== "em_analise" && <p className="mt-1 text-xs text-slate-500">Decidido em {data(p.decidido_em)}</p>}
              <DecidirAcesso oficina={p.oficina_id} acesso={p.acesso} />
            </Cartao>
          </li>
        ))}
      </ul>
      {pedidos.length === 0 && <p className="mt-6 text-sm text-slate-500">Nenhum pedido em análise ou recusado.</p>}
    </div>
  );
}
