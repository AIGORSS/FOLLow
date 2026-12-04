"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Papel } from "@/lib/tipos";

type Item = { href: string; rotulo: string; icone: string; extras?: string[]; soLateral?: boolean };

const todos: Item[] = [
  { href: "/", rotulo: "Painel", icone: "M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10" },
  { href: "/minhas", rotulo: "Minhas OS", icone: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" },
  { href: "/patio", rotulo: "Pátio", icone: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z" },
  { href: "/atendimentos", rotulo: "Atendimentos", icone: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" },
  { href: "/clientes", rotulo: "Clientes", icone: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0" },
  { href: "/veiculos", rotulo: "Veículos", icone: "M5 17h14M5 17a2 2 0 1 0 4 0M15 17a2 2 0 1 0 4 0M3 13l2-6h14l2 6v4H3z" },
  // No celular, os indicadores ficam no painel ("Ver indicadores") para não lotar a barra inferior.
  { href: "/relatorios", rotulo: "Indicadores", soLateral: true, icone: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { href: "/ajustes", rotulo: "Ajustes", extras: ["/equipe"], icone: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" },
];

/** Mecânico vê as próprias OS; atendimento e administração veem os cadastros. */
function itensDo(papel: Papel) {
  const ocultos = papel === "mecanico" ? ["/clientes", "/relatorios", "/ajustes"] : ["/minhas"];
  return todos.filter((i) => !ocultos.includes(i.href));
}

function Icone({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const ativo = (caminho: string, item: Item) =>
  item.href === "/"
    ? caminho === "/"
    : [item.href, ...(item.extras ?? [])].some((h) => caminho === h || caminho.startsWith(`${h}/`));

export function NavLateral({ papel }: { papel: Papel }) {
  const caminho = usePathname();
  const itens = itensDo(papel);
  return (
    <nav className="flex flex-col gap-1">
      {itens.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={ativo(caminho, i) ? "page" : undefined}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white aria-[current=page]:bg-marca-600 aria-[current=page]:text-white"
        >
          <Icone d={i.icone} />
          {i.rotulo}
        </Link>
      ))}
    </nav>
  );
}

export function NavInferior({ papel }: { papel: Papel }) {
  const caminho = usePathname();
  const itens = itensDo(papel).filter((i) => !i.soLateral);
  return (
    <nav
      style={{ gridTemplateColumns: `repeat(${itens.length}, minmax(0, 1fr))` }}
      className="fixed inset-x-0 bottom-0 z-20 grid border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      {itens.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={ativo(caminho, i) ? "page" : undefined}
          className="flex flex-col items-center gap-0.5 px-0.5 py-2 text-center text-[10px] font-medium leading-tight sm:text-[11px] text-slate-500 aria-[current=page]:text-marca-600"
        >
          <Icone d={i.icone} />
          {i.rotulo}
        </Link>
      ))}
    </nav>
  );
}
