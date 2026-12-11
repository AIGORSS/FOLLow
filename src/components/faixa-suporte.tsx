import { encerrarSuporte } from "@/app/plataforma/gestao-actions";
import type { SuporteAtual } from "@/lib/suporte";

/** Faixa fixa enquanto o administrador da plataforma vê o app como a oficina. */
export function FaixaSuporte({ suporte }: { suporte: SuporteAtual }) {
  const ate = new Date(suporte.expira_em).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  return (
    <div role="status" className="sticky top-0 z-40 border-b border-red-700 bg-red-600 px-4 py-2 text-sm text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <p><strong>Modo suporte:</strong> vendo como {suporte.oficina_nome}, só consulta (até {ate}).</p>
        <form action={encerrarSuporte}>
          <button className="min-h-9 rounded-lg bg-white px-3 font-semibold text-red-700 hover:bg-red-50">Sair do suporte</button>
        </form>
      </div>
    </div>
  );
}
