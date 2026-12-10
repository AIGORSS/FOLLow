import Link from "next/link";
import { avisoLicenca, type MinhaLicenca } from "@/lib/licenca";
import { linkWhatsApp } from "@/lib/validacao";

/** Faixa no topo do app quando a licença está vencendo, vencida ou só para consulta. */
export function FaixaLicenca({ licenca, admin }: { licenca: MinhaLicenca | null; admin: boolean }) {
  const aviso = avisoLicenca(licenca);
  // Vencendo/carência: só o dono vê. Só consulta: todos (explica por que não dá para salvar).
  if (!aviso || (!admin && licenca?.estado !== "somente_leitura")) return null;
  const zap = linkWhatsApp(licenca?.contato_whatsapp);
  return (
    <div role="status" className={`border-b px-4 py-2.5 text-sm ${aviso.grave ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-950"}`}>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <p>{aviso.texto}</p>
        <div className="flex gap-2">
          {admin && <Link href="/ajustes#plano" className="font-semibold underline">Ver meu plano</Link>}
          {zap && (
            <a href={`${zap}?text=${encodeURIComponent("Olá! Quero renovar a licença do AutoSyn.")}`} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
              Falar com a AutoSyn
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
