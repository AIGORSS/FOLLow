import Link from "next/link";
import type { Metadata } from "next";
import { Cartao } from "@/components/ui";
import { FormCadastro } from "./form";

export const metadata: Metadata = { title: "Criar conta" };

export default async function PaginaCadastro({ searchParams }: { searchParams: Promise<{ ind?: string }> }) {
  const { ind } = await searchParams;
  const indicacao = ind && /^[A-Za-z0-9]{6,12}$/.test(ind) ? ind.toUpperCase() : undefined;
  return (
    <Cartao>
      <h1 className="mb-4 text-xl font-bold">Criar conta</h1>
      {indicacao && <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-900">Você veio por indicação de outra oficina. 👋</p>}
      <FormCadastro indicacao={indicacao} />
      <p className="mt-6 text-center text-sm text-slate-600">
        Já tem conta?{" "}
        <Link href="/entrar" className="alvo-toque font-semibold text-marca-700 hover:underline">Entrar</Link>
      </p>
    </Cartao>
  );
}
