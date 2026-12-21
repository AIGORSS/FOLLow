import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { exigirSegundaEtapa, obterSessao } from "@/lib/sessao";
import { NOMES_PAPEIS, type Papel } from "@/lib/tipos";
import { Alerta, Botao, Cartao } from "@/components/ui";
import { sair } from "../(auth)/actions";
import { FormAceitarConvite, FormCriarOficina } from "./forms";
import { AvisosAparelho } from "@/components/avisos-aparelho";
import { chavePublicaPush } from "@/lib/push";
import { linkWhatsApp } from "@/lib/validacao";
import { Logo } from "@/components/marca";

export const metadata: Metadata = { title: "Bem-vindo" };

export default async function PaginaBemVindo() {
  const { supabase, perfil, metadados, email } = await obterSessao();
  if (perfil?.ativo && perfil.oficinas) redirect("/");
  await exigirSegundaEtapa();

  // Tem perfil ativo mas a oficina não aparece: ainda em análise ou recusada.
  const { data: situacoes } = perfil?.ativo ? await supabase.rpc("situacao_acesso") : { data: null };
  const situacao = (situacoes as { oficina_nome: string; acesso: string; motivo: string | null; solicitado_em: string; licenca_estado: string | null; bloqueio_motivo: string | null; contato_whatsapp: string | null }[] | null)?.[0];

  const zapAutoSyn = linkWhatsApp(situacao?.contato_whatsapp);

  const { data: convites } = perfil
    ? { data: null }
    : await supabase.rpc("convite_pendente");
  const convite = (convites as { oficina_nome: string; papel: Papel; nome: string | null }[] | null)?.[0];

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <p className="mb-8 text-center text-3xl">
          <Logo />
        </p>
        <Cartao>
          {perfil && !perfil.ativo ? (
            <>
              <h1 className="mb-3 text-xl font-bold">Acesso desativado</h1>
              <Alerta>Seu acesso à oficina foi desativado. Fale com o administrador.</Alerta>
            </>
          ) : situacao?.acesso === "liberada" && situacao.licenca_estado === "bloqueada" ? (
            <>
              <h1 className="mb-3 text-xl font-bold">Acesso suspenso</h1>
              <Alerta>
                O acesso da oficina <strong>{situacao.oficina_nome}</strong> ao AutoSyn está suspenso
                {situacao.bloqueio_motivo ? <>: {situacao.bloqueio_motivo}</> : perfil?.papel === "admin" ? " por falta de renovação da licença." : "."}
                {" "}Seus dados continuam guardados.
              </Alerta>
              {perfil?.papel === "admin" && zapAutoSyn ? (
                <a href={`${zapAutoSyn}?text=${encodeURIComponent(`Olá! Quero reativar o AutoSyn da oficina ${situacao.oficina_nome}.`)}`} target="_blank" rel="noopener noreferrer"
                  className="mt-4 flex min-h-11 items-center justify-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 text-sm font-semibold text-white hover:bg-marca-700">
                  Falar com a AutoSyn
                </a>
              ) : perfil?.papel !== "admin" ? (
                <p className="mt-3 text-sm text-slate-600">Fale com o responsável pela oficina.</p>
              ) : null}
              <a href="/bem-vindo" className="botao-3d botao-3d-claro mt-3 flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50">
                Verificar de novo
              </a>
            </>
          ) : situacao && perfil?.papel !== "admin" ? (
            <>
              <h1 className="mb-3 text-xl font-bold">Oficina aguardando liberação</h1>
              <Alerta tipo="info">
                A oficina <strong>{situacao.oficina_nome}</strong> ainda não foi liberada para uso. Fale com o responsável pela oficina.
              </Alerta>
            </>
          ) : situacao?.acesso === "recusada" ? (
            <>
              <h1 className="mb-3 text-xl font-bold">Pedido de acesso não aprovado</h1>
              <Alerta>
                O pedido da oficina <strong>{situacao.oficina_nome}</strong> não foi aprovado
                {situacao.motivo ? <>: {situacao.motivo}</> : "."}
              </Alerta>
            </>
          ) : situacao ? (
            <>
              <h1 className="text-xl font-bold">Pedido em análise</h1>
              <p className="mb-4 mt-1 text-sm text-slate-600">
                Recebemos o pedido de acesso da oficina <strong>{situacao.oficina_nome}</strong>
                {" "}em {new Date(situacao.solicitado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.
              </p>
              <Alerta tipo="info">
                Vamos conferir os dados e liberar o uso. Você recebe um e-mail em <strong>{email}</strong> assim que a oficina for liberada.
                Depois é só entrar de novo.
              </Alerta>
              {chavePublicaPush() && (
                <div className="mt-4"><AvisosAparelho chavePublica={chavePublicaPush()} /></div>
              )}
              <a href="/bem-vindo" className="botao-3d botao-3d-claro mt-4 flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50">
                Já foi liberada? Verificar de novo
              </a>
            </>
          ) : convite ? (
            <>
              <h1 className="text-xl font-bold">Você foi convidado</h1>
              <p className="mb-4 mt-1 text-sm text-slate-600">
                Oficina <strong>{convite.oficina_nome}</strong> · perfil {NOMES_PAPEIS[convite.papel]}
              </p>
              <FormAceitarConvite nome={convite.nome ?? metadados.nome ?? ""} />
            </>
          ) : (
            <>
              <h1 className="text-xl font-bold">Peça o acesso da sua oficina</h1>
              <p className="mb-4 mt-1 text-sm text-slate-600">
                Preencha como responsável pela oficina. Conferimos os dados e liberamos o uso; você recebe um e-mail
                quando estiver liberado. Depois você convida a sua equipe.
              </p>
              <FormCriarOficina nome={metadados.nome ?? ""} oficina={metadados.oficina_nome ?? ""} />
              <p className="mt-4 text-xs text-slate-500">
                Recebeu um convite? Peça ao administrador para convidar o e-mail <strong>{email}</strong> e recarregue esta página.
              </p>
            </>
          )}
          <form action={sair} className="mt-6 border-t border-slate-100 pt-4">
            <Botao variante="fantasma" className="w-full">Sair</Botao>
          </form>
        </Cartao>
      </div>
    </main>
  );
}
