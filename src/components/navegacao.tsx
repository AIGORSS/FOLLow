"use client";
import Link from "next/link";
import { PreferenciasAparencia } from "@/components/aparencia";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Papel } from "@/lib/tipos";

type Item = { href: string; rotulo: string; icone: string; extras?: string[] };

const I = {
  painel: "M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10",
  minhas: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z",
  patio: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z",
  atendimentos: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4",
  clientes: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21a8 8 0 0 1 16 0",
  veiculos: "M5 17h14M5 17a2 2 0 1 0 4 0M15 17a2 2 0 1 0 4 0M3 13l2-6h14l2 6v4H3z",
  indicadores: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  financeiro: "M3 6h18v12H3zM3 10h18M7 15h3",
  buscar: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  mais: "M4 6h16M4 12h16M4 18h16",
  agenda: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  estoque: "M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8",
  posvenda: "M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.1A8.4 8.4 0 1 1 21 11.5zM8.5 11.5l2.2 2.2 4.8-4.8",
  novo: "M12 5v14M5 12h14",
  ajustes: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
};

const ITENS: Record<string, Item> = {
  painel: { href: "/", rotulo: "Painel", icone: I.painel },
  minhas: { href: "/minhas", rotulo: "Minhas OS", icone: I.minhas },
  patio: { href: "/patio", rotulo: "Pátio", icone: I.patio },
  agenda: { href: "/agenda", rotulo: "Agenda", icone: I.agenda },
  estoque: { href: "/estoque", rotulo: "Estoque", icone: I.estoque },
  posvenda: { href: "/pos-venda", rotulo: "Pós-venda", icone: I.posvenda },
  atendimentos: { href: "/atendimentos", rotulo: "Atendimentos", icone: I.atendimentos },
  clientes: { href: "/clientes", rotulo: "Clientes", icone: I.clientes },
  veiculos: { href: "/veiculos", rotulo: "Veículos", icone: I.veiculos },
  buscar: { href: "/buscar", rotulo: "Buscar", icone: I.buscar },
  financeiro: { href: "/financeiro", rotulo: "Financeiro", icone: I.financeiro },
  indicadores: { href: "/relatorios", rotulo: "Indicadores", icone: I.indicadores },
  ajustes: { href: "/ajustes", rotulo: "Ajustes", extras: ["/equipe"], icone: I.ajustes },
};

/**
 * Menus por perfil. A busca fica no botão "Buscar…" (Ctrl K) do menu e na lupa do topo no celular. O mecânico começa pelas próprias OS; balcão e administração pelo painel.
 * No celular, a barra de baixo mostra só o essencial e o resto fica em "Mais".
 */
function menusPapel(papel: Papel) {
  if (papel === "mecanico") {
    return {
      lateral: [ITENS.minhas, ITENS.patio, ITENS.agenda, ITENS.atendimentos, ITENS.veiculos],
      inferior: [ITENS.minhas, ITENS.patio, ITENS.buscar],
      mais: [ITENS.agenda, ITENS.atendimentos, ITENS.veiculos],
      novo: false,
    };
  }
  return {
    lateral: [ITENS.painel, ITENS.agenda, ITENS.patio, ITENS.atendimentos, ITENS.clientes, ITENS.veiculos, ITENS.estoque, ITENS.posvenda, ITENS.financeiro, ITENS.indicadores, ITENS.ajustes],
    inferior: [ITENS.painel, ITENS.patio, ITENS.atendimentos],
    mais: [ITENS.agenda, ITENS.clientes, ITENS.veiculos, ITENS.estoque, ITENS.posvenda, ITENS.financeiro, ITENS.indicadores, ITENS.ajustes],
    novo: true,
  };
}

/** Menu do papel, sem as telas de módulos que não fazem parte do plano da oficina. */
function menus(papel: Papel, ocultos: string[] = []) {
  const m = menusPapel(papel);
  const ver = (i: Item) => !ocultos.includes(i.href);
  return { ...m, lateral: m.lateral.filter(ver), inferior: m.inferior.filter(ver), mais: m.mais.filter(ver) };
}

function Icone({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

const ativo = (caminho: string, item: Item) =>
  item.href === "/"
    ? caminho === "/"
    : [item.href, ...(item.extras ?? [])].some((h) => caminho === h || caminho.startsWith(`${h}/`));

export function NavLateral({ papel, ocultos = [] }: { papel: Papel; ocultos?: string[] }) {
  const caminho = usePathname();
  const { lateral, novo } = menus(papel, ocultos);
  return (
    <nav className="flex flex-col gap-1">
      {novo && (
        <Link
          href="/atendimentos/novo"
          className="mb-3 flex items-center justify-center gap-2 botao-3d botao-3d-primario rounded-lg bg-marca-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-marca-700"
        >
          <Icone d={I.novo} /> Novo atendimento
        </Link>
      )}
      {lateral.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={ativo(caminho, i) ? "page" : undefined}
          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-[#d1d5db] hover:bg-[#1f2937] hover:text-white aria-[current=page]:bg-[#1f2937] aria-[current=page]:text-white aria-[current=page]:shadow-[inset_3px_0_0_#3b82f6]"
        >
          <Icone d={i.icone} />
          {i.rotulo}
        </Link>
      ))}
    </nav>
  );
}

const itemBarra =
  "flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-center text-[10px] font-medium leading-tight tracking-tight text-slate-500 min-[360px]:text-[11px] min-[360px]:tracking-normal aria-[current=page]:text-marca-600";

export function NavInferior({
  papel, nome, papelNome, oficina, sair, plataforma = false, ocultos = [],
}: { papel: Papel; nome: string; papelNome: string; oficina: string; sair: () => Promise<void>; plataforma?: boolean; ocultos?: string[] }) {
  const caminho = usePathname();
  const { inferior, mais, novo } = menus(papel, ocultos);
  const [aberto, setAberto] = useState(false);
  const maisAtivo = mais.some((i) => ativo(caminho, i));

  // Fecha o menu "Mais" ao trocar de tela.
  const [ultimo, setUltimo] = useState(caminho);
  if (ultimo !== caminho) { setUltimo(caminho); setAberto(false); }

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto]);

  // Modo foco: no preenchimento do check-list a barra sai para não tirar a pessoa da tela por engano.
  if (/^\/atendimentos\/[^/]+\/checklist/.test(caminho)) return null;

  const colunas = inferior.length + 1 + (novo ? 1 : 0);
  const antes = novo ? inferior.slice(0, 2) : inferior;
  const depois = novo ? inferior.slice(2) : [];

  return (
    <>
      {aberto && (
        <div className="fixed inset-0 z-30 md:hidden" role="dialog" aria-modal="true" aria-label="Mais opções">
          <button aria-label="Fechar" className="absolute inset-0 bg-black/40" onClick={() => setAberto(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] shadow-xl animate-[entrar_.18s_ease-out]">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{nome}</p>
                <p className="truncate text-xs text-slate-500">{papelNome} · {oficina}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Link href="/seguranca" className="botao-3d botao-3d-claro rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Conta</Link>
                <form action={sair}>
                  <button className="botao-3d botao-3d-claro rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Sair</button>
                </form>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {mais.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  aria-current={ativo(caminho, i) ? "page" : undefined}
                  className="botao-3d botao-3d-claro flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 px-2 py-3 text-center text-xs font-medium text-slate-700 hover:bg-slate-50 aria-[current=page]:border-marca-600 aria-[current=page]:text-marca-700"
                >
                  <Icone d={i.icone} className="h-6 w-6" />
                  {i.rotulo}
                </Link>
              ))}
            </div>
            {plataforma && (
              <Link href="/plataforma" className="botao-3d botao-3d-claro mt-2 flex min-h-11 items-center justify-center rounded-2xl border border-dashed border-marca-600 text-sm font-semibold text-marca-700 hover:bg-marca-50">
                Gerenciar plataforma
              </Link>
            )}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <PreferenciasAparencia />
            </div>
          </div>
        </div>
      )}
      <nav
        style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}
        className="fixed inset-x-0 bottom-0 z-40 grid border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {antes.map((i) => (
          <Link key={i.href} href={i.href} aria-current={ativo(caminho, i) ? "page" : undefined} className={itemBarra}>
            <Icone d={i.icone} />
            {i.rotulo}
          </Link>
        ))}
        {novo && (
          <Link href="/atendimentos/novo" aria-label="Novo atendimento" className="flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold text-marca-600">
            <span className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-marca-600 text-white shadow-lg ring-4 ring-slate-50">
              <Icone d={I.novo} className="h-6 w-6" />
            </span>
            Novo
          </Link>
        )}
        {depois.map((i) => (
          <Link key={i.href} href={i.href} aria-current={ativo(caminho, i) ? "page" : undefined} className={itemBarra}>
            <Icone d={i.icone} />
            {i.rotulo}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={aberto}
          aria-current={maisAtivo ? "page" : undefined}
          onClick={() => setAberto((a) => !a)}
          className={itemBarra}
        >
          <Icone d={I.mais} />
          Mais
        </button>
      </nav>
    </>
  );
}
