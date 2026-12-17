"use client";
import { usePathname } from "next/navigation";

/** Telas de quadro e listas grandes (Pátio, Atendimentos, Veículos) usam a largura toda. */
const LARGURA_TOTAL = ["/patio", "/atendimentos", "/veiculos"];
/** Painéis de acompanhamento aproveitam monitores largos; formulários e fichas ficam numa coluna de leitura confortável. */
const LARGURA_AMPLA = ["/", "/agenda", "/financeiro", "/relatorios", "/estoque"];

export function Principal({ children }: { children: React.ReactNode }) {
  const rota = usePathname();
  const largura = LARGURA_TOTAL.includes(rota) ? "max-w-none md:pt-6" : LARGURA_AMPLA.includes(rota) ? "max-w-[1600px] md:pt-8" : "max-w-5xl md:pt-10";
  return (
    <main className={`mx-auto px-4 pb-28 pt-6 md:px-8 md:pb-10 ${largura}`}>
      {children}
    </main>
  );
}
