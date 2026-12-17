import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { moeda } from "@/lib/orcamento";
import { ESTADOS, dataBR, mensagemCobranca, nomeCiclo, prazoTexto, type EstadoLicenca } from "@/lib/licenca";
import { linkWhatsApp } from "@/lib/validacao";
import { Alerta, Cartao, Etiqueta, Vazio, CabecalhoPainel } from "@/components/ui";
import { BotaoCobrar } from "../gestao-forms";
import type { Config } from "../tipos";

export const metadata: Metadata = { title: "Plataforma · cobranças" };

type Cobranca = {
  oficina_id: string; nome: string; responsavel_nome: string | null; telefone: string | null; licenca_estado: EstadoLicenca;
  licenca_ate: string; dias: number; em_teste: boolean; plano: string | null; preco_mensal: number | null;
  ciclo_meses: number; valor_ciclo: number | null; cobrado_em: string | null;
};

const TRES_DIAS = 3 * 24 * 3600_000;
const recente = (c: { cobrado_em: string | null }, agora = Date.now()) =>
  c.cobrado_em != null && agora - new Date(c.cobrado_em).getTime() < TRES_DIAS;

export default async function PaginaCobrancas() {
  const { supabase } = await obterSessao();
  const [{ data, error }, { data: cfg }] = await Promise.all([
    supabase.rpc("plataforma_cobrancas"),
    supabase.rpc("plataforma_ler_config"),
  ]);
  const config = cfg as Config | null;
  const lista = (data ?? []) as Cobranca[];
  const pendentes = lista.filter((c) => !recente(c));
  const cobradas = lista.filter(recente);
  const total = pendentes.reduce((s, c) => s + (c.em_teste ? 0 : Number(c.valor_ciclo ?? 0)), 0);

  const Item = ({ c }: { c: Cobranca }) => {
    const zap = linkWhatsApp(c.telefone);
    const msg = mensagemCobranca({
      nome: c.nome, responsavel: c.responsavel_nome, estado: c.licenca_estado, ate: c.licenca_ate, em_teste: c.em_teste,
      valor: c.valor_ciclo, meses: c.ciclo_meses, pix: config?.chave_pix,
    });
    return (
      <Cartao className="!p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Link href={`/plataforma/oficinas/${c.oficina_id}`} className="font-semibold hover:underline">{c.nome}</Link>
            <p className="text-sm text-slate-600">
              {c.plano ?? "Sem plano"}{c.em_teste ? " · teste grátis" : ` · ${nomeCiclo(c.ciclo_meses).toLowerCase()} ${moeda(c.valor_ciclo)}`}
              {" · "}vence {dataBR(c.licenca_ate)} ({prazoTexto(c.dias)})
            </p>
            {c.cobrado_em && <p className="text-xs text-slate-500">Cobrado em {new Date(c.cobrado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>}
            {!zap && <p className="text-xs text-red-700">Sem WhatsApp cadastrado.</p>}
          </div>
          <div className="flex flex-col items-end gap-2">
            <Etiqueta cor={ESTADOS[c.licenca_estado].cor}>{ESTADOS[c.licenca_estado].rotulo}</Etiqueta>
            <BotaoCobrar oficina={c.oficina_id} href={zap ? `${zap}?text=${encodeURIComponent(msg)}` : null} cobrado={recente(c)} />
          </div>
        </div>
      </Cartao>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cobranças</h1>
        <p className="mt-1 text-sm text-slate-600">
          Oficinas vencendo nos próximos {config?.avisar_dias ?? 7} dias ou já vencidas. A mensagem já vai com o valor
          {config?.chave_pix ? " e a sua chave Pix" : ""}. Depois de cobrar, a oficina sai da lista por 3 dias.
        </p>
      </div>
      {error && <Alerta>{error.message}</Alerta>}
      {!config?.chave_pix && (
        <Alerta tipo="info">Cadastre sua chave Pix em <Link href="/plataforma/regras" className="font-semibold underline">Regras e avisos</Link> para ela ir junto na mensagem.</Alerta>
      )}
      {pendentes.length > 0 && (
        <p className="text-sm text-slate-700">{pendentes.length} para cobrar · <strong>{moeda(total)}</strong> a receber</p>
      )}
      {pendentes.length === 0 ? (
        <Vazio titulo="Nada para cobrar agora">Quando uma licença estiver perto de vencer, ela aparece aqui.</Vazio>
      ) : (
        <ul className="flex flex-col gap-2">{pendentes.map((c) => <li key={c.oficina_id}><Item c={c} /></li>)}</ul>
      )}
      {cobradas.length > 0 && (
        <section>
          <CabecalhoPainel titulo="Cobradas nos últimos 3 dias" icone="dinheiro" tom="ambar" className="mb-0" />
          <p className="text-sm text-slate-600">Aguardando pagamento. Registre o pagamento na página da oficina.</p>
          <ul className="mt-3 flex flex-col gap-2">{cobradas.map((c) => <li key={c.oficina_id}><Item c={c} /></li>)}</ul>
        </section>
      )}
    </div>
  );
}
