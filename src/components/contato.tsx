import { linkWhatsApp, somenteDigitos } from "@/lib/validacao";

const base =
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marca-600";

/** Atalhos de WhatsApp e ligação para usar nas listas, sem abrir o cadastro. */
export function ContatoRapido({ telefone, nome }: { telefone: string | null | undefined; nome?: string }) {
  const whats = linkWhatsApp(telefone);
  const digitos = somenteDigitos(telefone ?? "");
  if (!whats) return null;
  const quem = nome ? ` ${nome}` : "";
  return (
    <div className="flex shrink-0 gap-1.5">
      <a
        href={whats}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`WhatsApp${quem}`}
        title="WhatsApp"
        className={`${base} border-green-200 bg-green-50 text-green-700 hover:bg-green-100`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" />
        </svg>
      </a>
      <a
        href={`tel:+55${digitos.length <= 11 ? digitos : digitos.slice(-11)}`}
        aria-label={`Ligar${quem}`}
        title="Ligar"
        className={`${base} border-slate-300 bg-white text-slate-700 hover:bg-slate-100`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
        </svg>
      </a>
    </div>
  );
}
