import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { ESTADOS, FORMAS_PAGAMENTO, MODULOS, dataBR, mensagemCobranca, prazoTexto, usoPct, usoTexto, type EstadoLicenca } from "@/lib/licenca";
import { formatarTelefone, linkWhatsApp } from "@/lib/validacao";
import { NOMES_PAPEIS, type Papel } from "@/lib/tipos";
import { Cartao, Etiqueta } from "@/components/ui";
import type { Plano } from "../../tipos";
import { ExcluirPagamento, FormBloqueio, FormLicenca, FormNota, FormPagamento } from "./forms";

export const metadata: Metadata = { title: "Plataforma · oficina" };

type Detalhe = {
  id: string; nome: string; cidade: string | null; telefone: string | null; cnpj: string | null; email: string | null;
  acesso: string; criada_em: string; mensagem: string | null;
  plano_id: string | null; plano: string | null; preco_mensal: number | null; modulos: string[] | null;
  licenca_ate: string | null; dias: number | null; em_teste: boolean; licenca_estado: EstadoLicenca;
  bloqueada: boolean; bloqueio_motivo: string | null;
  usuarios: number; max_usuarios: number | null; atendimentos_mes: number; max_atendimentos_mes: number | null;
  atendimentos_total: number; armazenamento_mb: number; max_armazenamento_mb: number | null; ultimo_uso: string | null;
  equipe: { nome: string; email: string; papel: Papel; ativo: boolean }[];
  pagamentos: { id: string; valor: number; meses: number; pago_em: string; forma: string; observacao: string | null; validade_nova: string }[];
  eventos: { tipo: string; detalhe: string; em: string }[];
};

const quando = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

function Barra({ rotulo, uso, limite, unidade = "" }: { rotulo: string; uso: number; limite: number | null; unidade?: string }) {
  const pct = usoPct(uso, limite);
  return (
    <div>
      <div className="flex justify-between text-sm"><span className="text-slate-600">{rotulo}</span><span className="font-semibold">{usoTexto(uso, limite, unidade)}</span></div>
      {limite != null && (
        <div className="mt-1 h-2 rounded-full bg-slate-100">
          <div className={`h-2 rounded-full ${pct >= 100 ? "bg-red-500" : pct >= 80 ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export default async function DetalheOficina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase } = await obterSessao();
  const [{ data }, { data: planos }] = await Promise.all([
    supabase.rpc("plataforma_oficina", { p_oficina: id }),
    supabase.rpc("plataforma_planos"),
  ]);
  const o = data as Detalhe | null;
  if (!o) notFound();
  const estado = ESTADOS[o.licenca_estado];
  const zap = linkWhatsApp(o.telefone);
  const responsavel = o.equipe.find((p) => p.papel === "admin");
  const msg = mensagemCobranca({ nome: o.nome, responsavel: responsavel?.nome, estado: o.licenca_estado, ate: o.licenca_ate, em_teste: o.em_teste });
  const forma = Object.fromEntries(FORMAS_PAGAMENTO.map((f) => [f.valor, f.rotulo])) as Record<string, string>;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/plataforma/oficinas" className="text-sm font-semibold text-slate-600 hover:text-slate-900">← Oficinas</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{o.nome}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {o.cidade ?? "Cidade não informada"} · cliente desde {dataBR(o.criada_em)}
            {o.ultimo_uso ? ` · último uso ${new Date(o.ultimo_uso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta cor={estado.cor}>{estado.rotulo}</Etiqueta>
          {zap && (
            <a href={`${zap}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"
              className="flex min-h-10 items-center rounded-lg border border-green-300 bg-white px-3 text-sm font-semibold text-green-800 hover:bg-green-50">
              WhatsApp {formatarTelefone(o.telefone)}
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao className="lg:col-span-2">
          <h2 className="font-bold">Licença</h2>
          <p className="mt-1 text-sm text-slate-600">
            {o.plano ?? "Sem plano"} · {o.em_teste ? "teste grátis" : `${moeda(o.preco_mensal)}/mês`} ·{" "}
            {o.licenca_ate ? `válida até ${dataBR(o.licenca_ate)} (${prazoTexto(o.dias)})` : "sem vencimento"}
          </p>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">Plano e validade</h3>
              <FormLicenca oficina={o.id} planos={(planos ?? []) as Plano[]} plano={o.plano_id} ate={o.licenca_ate} emTeste={o.em_teste} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">Registrar pagamento</h3>
              <FormPagamento oficina={o.id} preco={o.preco_mensal} ate={o.licenca_ate} />
            </div>
          </div>
        </Cartao>

        <div className="flex flex-col gap-4">
          <Cartao>
            <h2 className="font-bold">Uso do plano</h2>
            <div className="mt-3 flex flex-col gap-3">
              <Barra rotulo="Usuários ativos" uso={o.usuarios} limite={o.max_usuarios} />
              <Barra rotulo="Atendimentos no mês" uso={o.atendimentos_mes} limite={o.max_atendimentos_mes} />
              <Barra rotulo="Fotos e vídeos" uso={Math.round(o.armazenamento_mb)} limite={o.max_armazenamento_mb} unidade=" MB" />
              <p className="text-xs text-slate-500">{o.atendimentos_total} atendimentos desde o início.</p>
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-700">Módulos</h3>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {MODULOS.map((m) => {
                const tem = !o.modulos || o.modulos.includes(m.valor);
                return <li key={m.valor}><Etiqueta cor={tem ? "verde" : "cinza"}>{tem ? "✓" : "✕"} {m.rotulo}</Etiqueta></li>;
              })}
            </ul>
          </Cartao>
          <Cartao>
            <h2 className="mb-3 font-bold">Bloqueio</h2>
            <FormBloqueio oficina={o.id} bloqueada={o.bloqueada} motivo={o.bloqueio_motivo} />
          </Cartao>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Cartao>
          <h2 className="font-bold">Equipe</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {o.equipe.map((p) => (
              <li key={p.email} className={p.ativo ? "" : "text-slate-400"}>
                <p className="font-medium">{p.nome} <span className="font-normal text-slate-500">· {NOMES_PAPEIS[p.papel]}{p.ativo ? "" : " · desativado"}</span></p>
                <p className="break-all text-xs text-slate-500">{p.email}</p>
              </li>
            ))}
          </ul>
          {(o.cnpj || o.email) && (
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">{o.cnpj ? `CNPJ ${o.cnpj}` : ""}{o.cnpj && o.email ? " · " : ""}{o.email ?? ""}</p>
          )}
        </Cartao>
        <Cartao>
          <h2 className="font-bold">Pagamentos</h2>
          {o.pagamentos.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">Nenhum pagamento registrado.</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-slate-100 text-sm">
              {o.pagamentos.map((g) => (
                <li key={g.id} className="py-2">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold">{moeda(g.valor)}</span>
                    <span className="text-slate-600">{dataBR(g.pago_em)}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {forma[g.forma] ?? g.forma} · {g.meses} {g.meses === 1 ? "mês" : "meses"} · até {dataBR(g.validade_nova)}
                    {g.observacao ? ` · ${g.observacao}` : ""}
                  </p>
                  <ExcluirPagamento oficina={o.id} pagamento={g.id} />
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        <Cartao>
          <h2 className="font-bold">Histórico</h2>
          <div className="mt-3"><FormNota oficina={o.id} /></div>
          <ul className="mt-4 flex flex-col gap-2 text-sm">
            {o.eventos.map((e, i) => (
              <li key={i} className={e.tipo === "nota" ? "rounded-lg bg-amber-50 p-2" : ""}>
                <p>{e.detalhe}</p>
                <p className="text-xs text-slate-500">{quando(e.em)}</p>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
    </div>
  );
}
