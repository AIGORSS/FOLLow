import type { ReactNode } from "react";
import { NOME_MODULO, type Modulo } from "@/lib/licenca";
import { minhaLicenca, moduloIncluido } from "@/lib/licenca-servidor";
import { linkWhatsApp } from "@/lib/validacao";
import { Vazio } from "@/components/ui";

/** Mostra a tela só se o módulo fizer parte do plano da oficina. */
export async function GuardaModulo({ modulo, children }: { modulo: Modulo; children: ReactNode }) {
  const licenca = await minhaLicenca();
  if (moduloIncluido(licenca, modulo)) return <>{children}</>;
  const zap = linkWhatsApp(licenca?.contato_whatsapp);
  return (
    <div className="mx-auto max-w-xl py-10">
      <Vazio titulo={`${NOME_MODULO[modulo]} não faz parte do seu plano`}>
        <p>Seu plano atual é o <strong>{licenca?.plano ?? "—"}</strong>. Para usar {NOME_MODULO[modulo]}, fale com a AutoSyn e mude de plano.</p>
        {zap && (
          <a href={`${zap}?text=${encodeURIComponent(`Olá! Quero liberar o módulo ${NOME_MODULO[modulo]} no AutoSyn.`)}`} target="_blank" rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-11 items-center botao-3d botao-3d-primario rounded-lg bg-marca-600 px-4 font-semibold text-white hover:bg-marca-700">
            Falar com a AutoSyn
          </a>
        )}
      </Vazio>
    </div>
  );
}
