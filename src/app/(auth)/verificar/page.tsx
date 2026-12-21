import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Cartao } from "@/components/ui";
import { obterSessao } from "@/lib/sessao";
import { destinoSeguro } from "@/lib/destino";
import { sair } from "../actions";
import { FormVerificar } from "./form";

export const metadata: Metadata = { title: "Código de verificação" };

export default async function PaginaVerificar({ searchParams }: { searchParams: Promise<{ proximo?: string }> }) {
  const destino = destinoSeguro((await searchParams).proximo);
  const { supabase, aal } = await obterSessao();
  if (aal === "aal2") redirect(destino);
  const { data } = await supabase.auth.mfa.listFactors();
  const fator = data?.totp.find((f) => f.status === "verified");
  if (!fator) redirect(destino);

  return (
    <Cartao>
      <h1 className="text-xl font-bold">Código de verificação</h1>
      <p className="mt-1 mb-4 text-sm text-slate-600">
        Abra o aplicativo autenticador (Google Authenticator, Microsoft Authenticator, Authy…) e digite o código de 6 números da AutoSyn.
      </p>
      <FormVerificar fatorId={fator.id} destino={destino} />
      <form action={sair} className="mt-6 text-center">
        <button className="text-sm font-semibold text-slate-600 hover:underline">Sair e entrar com outra conta</button>
      </form>
      <p className="mt-4 text-center text-xs text-slate-500">
        Perdeu o celular? Fale com o suporte da AutoSyn para conferir sua identidade e desativar a verificação.
      </p>
    </Cartao>
  );
}
