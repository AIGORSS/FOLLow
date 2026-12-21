"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/plataforma", rotulo: "Visão geral" },
  { href: "/plataforma/oficinas", rotulo: "Oficinas" },
  { href: "/plataforma/cobrancas", rotulo: "Cobranças" },
  { href: "/plataforma/financeiro", rotulo: "Financeiro" },
  { href: "/plataforma/uso", rotulo: "Uso" },
  { href: "/plataforma/pedidos", rotulo: "Pedidos de acesso" },
  { href: "/plataforma/planos", rotulo: "Planos e cupons" },
  { href: "/plataforma/avisos", rotulo: "Avisos" },
  { href: "/plataforma/regras", rotulo: "Regras" },
  { href: "/plataforma/equipe", rotulo: "Equipe" },
  { href: "/plataforma/seguranca", rotulo: "Segurança" },
];

export function AbasPlataforma({ pedidos, cobrar, alertas = 0 }: { pedidos: number; cobrar: number; alertas?: number }) {
  const atual = usePathname();
  return (
    <nav aria-label="Painel da plataforma" className="mx-auto max-w-6xl overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 pt-3">
        {ABAS.map((a) => {
          const ativo = a.href === "/plataforma" ? atual === a.href : atual.startsWith(a.href);
          return (
            <li key={a.href}>
              <Link
                href={a.href}
                aria-current={ativo ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-semibold ${
                  ativo ? "border-marca-600 text-marca-700" : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {a.rotulo}
                {a.href === "/plataforma/pedidos" && pedidos > 0 && (
                  <span className="rounded-full bg-marca-600 px-2 py-0.5 text-xs text-white">{pedidos}</span>
                )}
                {a.href === "/plataforma/seguranca" && alertas > 0 && (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">{alertas}</span>
                )}
                {a.href === "/plataforma/cobrancas" && cobrar > 0 && (
                  <span className="rounded-full bg-green-600 px-2 py-0.5 text-xs text-white">{cobrar}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
