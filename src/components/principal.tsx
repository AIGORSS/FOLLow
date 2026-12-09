"use client";
import { usePathname } from "next/navigation";

/** Telas de quadro e listas grandes (Pátio, Atendimentos, Veículos) usam a largura toda; as demais ficam numa coluna de leitura confortável. */
const LARGURA_TOTAL = ["/patio", "/atendimentos", "/veiculos"];

export function Principal({ children }: { children: React.ReactNode }) {
  const larga = LARGURA_TOTAL.includes(usePathname());
  return (
    <main className={`mx-auto px-4 pb-28 pt-6 md:px-8 md:pb-10 ${larga ? "max-w-none md:pt-6" : "max-w-5xl md:pt-10"}`}>
      {children}
    </main>
  );
}
