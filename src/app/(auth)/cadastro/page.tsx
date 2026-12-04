import Link from "next/link";
import type { Metadata } from "next";
import { Cartao } from "@/components/ui";
import { FormCadastro } from "./form";

export const metadata: Metadata = { title: "Criar conta" };

export default function PaginaCadastro() {
  return (
    <Cartao>
      <h1 className="mb-4 text-xl font-bold">Criar conta</h1>
      <FormCadastro />
      <p className="mt-6 text-center text-sm text-slate-600">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-semibold text-marca-700 hover:underline">Entrar</Link>
      </p>
    </Cartao>
  );
}
