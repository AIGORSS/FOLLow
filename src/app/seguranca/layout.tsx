import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/marca";

/** Segurança da conta: fora do app da oficina (vale também para quem só usa o painel da plataforma). */
export default function LayoutSeguranca({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <Link href="/" className="text-xl"><Logo /></Link>
          <Link href="/" className="text-sm font-semibold text-slate-600 hover:text-slate-900">← Voltar</Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">{children}</main>
    </div>
  );
}
