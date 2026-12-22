import type { Metadata } from "next";
import { Alerta, Cartao } from "@/components/ui";
import { exigirSegundaEtapa, obterSessao } from "@/lib/sessao";
import { DuasEtapas } from "./duas-etapas";
import { FormTrocarSenha, BotaoSairDeTodos } from "./forms";

export const metadata: Metadata = { title: "Segurança da conta" };

export default async function PaginaSeguranca({ searchParams }: { searchParams: Promise<{ para?: string }> }) {
  const { para } = await searchParams;
  await exigirSegundaEtapa("/seguranca");
  const { supabase, email } = await obterSessao();
  const [{ data: fatores }, { data: demo }] = await Promise.all([supabase.auth.mfa.listFactors(), supabase.rpc("eh_demo")]);
  const fator = fatores?.totp.find((f) => f.status === "verified");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Segurança da conta</h1>
        <p className="text-sm text-slate-600">{email}</p>
      </div>

      {para === "plataforma" && !fator && (
        <Alerta tipo="info">
          Para usar o painel da plataforma (licenças, suporte e dados de todas as oficinas), ative a verificação em duas etapas.
        </Alerta>
      )}

      <Cartao>
        <h2 className="text-lg font-semibold">Verificação em duas etapas</h2>
        <p className="mt-1 text-sm text-slate-600">
          Além da senha, o login pede um código de 6 números do aplicativo autenticador do seu celular.
          Mesmo que alguém descubra sua senha, não entra sem o celular.
        </p>
        <div className="mt-4">
          {demo ? (
            <Alerta tipo="info">Na demonstração esta opção fica desligada.</Alerta>
          ) : (
            <DuasEtapas fatorId={fator?.id ?? null} destino={para === "plataforma" ? "/plataforma" : "/seguranca"} />
          )}
        </div>
      </Cartao>

      {!demo && (
        <Cartao>
          <h2 className="text-lg font-semibold">Trocar senha</h2>
          <div className="mt-4"><FormTrocarSenha /></div>
        </Cartao>
      )}

      <Cartao>
        <h2 className="text-lg font-semibold">Sair de todos os aparelhos</h2>
        <p className="mt-1 text-sm text-slate-600">
          Perdeu o celular ou acha que alguém sabe sua senha? Encerre a sessão em todos os aparelhos e, depois, troque a senha.
        </p>
        <div className="mt-4"><BotaoSairDeTodos /></div>
      </Cartao>
    </div>
  );
}
