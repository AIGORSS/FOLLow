import type { CSSProperties, ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { identidadeCor } from "@/lib/cores";
import { formatarTelefone, linkWhatsApp } from "@/lib/validacao";
import { avisoCurto } from "@/lib/privacidade";

export type Identidade = {
  id?: string; nome: string; logo: string | null; cor: string | null; telefone: string | null; retencao_midia_meses?: number;
};

/** Nome, logo, cor e telefone da oficina a partir do link público. */
export async function carregarIdentidade(supabase: SupabaseClient, token: string): Promise<Identidade | null> {
  const { data } = await supabase.rpc("identidade_publica", { p_token: token });
  return (data as Identidade | null) ?? null;
}

/**
 * Variáveis de cor das páginas do cliente: os botões "marca" passam a usar a cor da oficina
 * (quando ela tem contraste suficiente com texto branco).
 */
export function estiloMarca(cor: string | null | undefined): CSSProperties {
  const c = identidadeCor(cor);
  return {
    "--color-marca-500": c.botao,
    "--color-marca-600": c.botao,
    "--color-marca-700": c.botaoEscuro,
  } as CSSProperties;
}

/** Faixa do topo com logo e nome da oficina. */
export function CabecalhoPublico({
  identidade, nomeReserva, detalhe, acoes,
}: { identidade: Identidade | null; nomeReserva: string; detalhe?: ReactNode; acoes?: ReactNode }) {
  const c = identidadeCor(identidade?.cor);
  const nome = identidade?.nome ?? nomeReserva;
  return (
    <header
      className="-mx-4 -mt-6 mb-6 px-4 py-5 print:mx-0 print:mt-0 print:border-b print:border-slate-300 print:bg-transparent print:px-0 print:text-black"
      style={{ backgroundColor: c.faixa, color: c.textoNaFaixa }}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {identidade?.logo ? (
            <span className="flex h-14 max-w-32 shrink-0 items-center justify-center rounded-lg bg-[#fff] p-1.5 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={identidade.logo} alt={`Logo ${nome}`} className="max-h-11 max-w-28 object-contain" />
            </span>
          ) : (
            <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 text-lg font-bold">
              {nome.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-lg font-bold leading-tight">{nome}</p>
            {detalhe && <p className="truncate text-sm opacity-90">{detalhe}</p>}
          </div>
        </div>
        {acoes && <div className="shrink-0">{acoes}</div>}
      </div>
    </header>
  );
}

/** Botão flutuante "Falar com a oficina" no WhatsApp. */
export function FalarComOficina({ telefone, mensagem, acima = false }: { telefone: string | null | undefined; mensagem?: string; acima?: boolean }) {
  const link = linkWhatsApp(telefone);
  if (!link) return null;
  const href = mensagem ? `${link}?text=${encodeURIComponent(mensagem)}` : link;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Falar com a oficina no WhatsApp (${formatarTelefone(telefone)})`}
      className={`fixed right-4 z-30 flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full bg-[#16a34a] p-3 text-sm font-semibold text-white shadow-lg hover:bg-[#15803d] sm:px-4 print:hidden ${acima ? "bottom-24 sm:bottom-5" : "bottom-5"}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" />
      </svg>
      {/* No celular é só o ícone redondo, para não cobrir a linha do tempo nem os itens. */}
      <span className="sr-only sm:not-sr-only">Falar com a oficina</span>
    </a>
  );
}

/** Rodapé das páginas do cliente: aviso curto de privacidade (LGPD) e link para a política da oficina. */
export function AvisoPrivacidade({ identidade }: { identidade: Identidade | null }) {
  if (!identidade?.id) return <p className="mt-8 px-16 text-center text-xs text-slate-400 sm:px-0">AutoSyn · gestão de oficina</p>;
  return (
    // No celular, espaço à direita para o botão flutuante do WhatsApp não cobrir o texto no fim da página.
    <footer className="mt-10 border-t border-slate-200 pt-4 pr-16 text-xs leading-relaxed text-slate-500 sm:pr-0 print:hidden">
      <p>{avisoCurto(identidade.nome, identidade.retencao_midia_meses ?? 12)}</p>
      <p className="mt-2">
        <a href={`/privacidade/${identidade.id}`} className="font-semibold text-slate-700 underline">Política de privacidade</a>
        <span aria-hidden> · </span>AutoSyn · gestão de oficina
      </p>
    </footer>
  );
}

/** Link expirado, trocado ou inexistente. */
export function LinkIndisponivel() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-4xl" aria-hidden>🔒</p>
      <h1 className="text-xl font-bold">Este link não está mais disponível</h1>
      <p className="text-slate-600">
        Ele pode ter expirado ou sido trocado pela oficina, para proteger os seus dados. Peça um novo link à oficina.
      </p>
    </main>
  );
}
