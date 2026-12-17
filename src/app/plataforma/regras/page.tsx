import type { Metadata } from "next";
import { obterSessao } from "@/lib/sessao";
import { Alerta, Cartao, CabecalhoPainel } from "@/components/ui";
import { FormRegras, type Regras } from "./form-regras";
import { FormCobrancaConfig } from "../gestao-forms";
import type { Config } from "../tipos";

export const metadata: Metadata = { title: "Plataforma · regras" };

export default async function PaginaRegras() {
  const { supabase } = await obterSessao();
  const { data, error } = await supabase.rpc("plataforma_ler_config");
  const regras = data as Regras | null;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Regras</h1>
        <p className="mt-1 text-sm text-slate-600">Valem para todas as oficinas. Ao salvar, as situações das licenças são recalculadas na hora.</p>
      </div>
      {error && <Alerta>{error.message}</Alerta>}
      {regras && <Cartao><FormRegras regras={regras} /></Cartao>}
      {regras && (
        <Cartao>
          <CabecalhoPainel titulo="Cobrança, recibo e indicação" icone="dinheiro" tom="marca" className="mb-0" />
          <p className="mb-4 mt-1 text-sm text-slate-600">Descontos para quem paga vários meses de uma vez, sua chave Pix, os dados do recibo e o bônus de indicação.</p>
          <FormCobrancaConfig config={regras as unknown as Config} />
        </Cartao>
      )}
      <Cartao>
        <CabecalhoPainel titulo="Como funciona" icone="nota" tom="grafite" className="mb-0" />
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>Ao liberar uma oficina, ela começa o teste grátis no plano padrão.</li>
          <li>Faltando os dias de aviso, o dono da oficina vê uma faixa no app e recebe notificação.</li>
          <li>Venceu: entra na carência (usa normalmente, com aviso). Você é notificado.</li>
          <li>Passou a carência: fica só para consulta (ou bloqueada, conforme a regra acima).</li>
          <li>Ao registrar um pagamento, a validade avança e tudo volta ao normal na hora.</li>
          <li>Você pode bloquear qualquer oficina manualmente em Oficinas → a oficina → Bloqueio.</li>
        </ol>
      </Cartao>
    </div>
  );
}
