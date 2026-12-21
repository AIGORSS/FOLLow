import Link from "next/link";
import type { Metadata } from "next";
import { Logo } from "@/components/marca";
import { Alerta, Cartao } from "@/components/ui";
import { FormDemo } from "./form";

export const metadata: Metadata = {
  title: "Demonstração",
  description: "Use o AutoSyn com uma oficina de exemplo, sem cadastro.",
};

export default async function PaginaDemo({ searchParams }: { searchParams: Promise<{ expirou?: string }> }) {
  const { expirou } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="text-3xl"><Logo /></Link>
          <p className="mt-1 text-sm text-slate-600">Gerenciamento de oficina</p>
        </div>
        <Cartao>
          <h1 className="text-xl font-bold">Experimente sem cadastro</h1>
          <p className="mt-2 text-sm text-slate-600">
            Você entra numa oficina de exemplo, só sua, com clientes, carros, orçamentos e ordens de serviço fictícios.
            Pode mexer à vontade: criar atendimentos, fazer check-list, aprovar orçamento, entregar o carro.
          </p>
          <ul className="my-4 space-y-1.5 text-sm text-slate-700">
            <li>• Veja como dono, balcão ou mecânico, trocando o perfil na faixa do topo.</li>
            <li>• Nada sai para fora: sem e-mails e sem mensagens para ninguém.</li>
            <li>• Tudo é apagado sozinho em 24 horas.</li>
          </ul>
          {expirou && <div className="mb-3"><Alerta tipo="info">Sua demonstração anterior terminou. Abra uma nova.</Alerta></div>}
          <FormDemo />
          <p className="mt-6 text-center text-sm text-slate-600">
            Gostou?{" "}
            <Link href="/cadastro" className="font-semibold text-marca-700 hover:underline">Criar a conta da minha oficina</Link>
          </p>
        </Cartao>
      </div>
    </main>
  );
}
