import Link from "next/link";
import type { Metadata } from "next";
import { Alerta, Cartao } from "@/components/ui";
import { LimparPaginasOffline } from "@/components/service-worker";
import { FormEntrar } from "./form";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaEntrar({ searchParams }: { searchParams: Promise<{ erro?: string; proximo?: string }> }) {
  const { erro, proximo } = await searchParams;
  return (
    <Cartao>
      <LimparPaginasOffline />
      <h1 className="mb-4 text-xl font-bold">Entrar</h1>
      {erro === "link" && (
        <div className="mb-4"><Alerta>O link de confirmação é inválido ou expirou. Tente entrar ou crie a conta novamente.</Alerta></div>
      )}
      <FormEntrar proximo={proximo} />
      <p className="mt-6 text-center text-sm text-slate-600">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-semibold text-marca-700 hover:underline">Criar conta</Link>
      </p>
    </Cartao>
  );
}
