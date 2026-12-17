import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SCRIPT_APARENCIA } from "@/lib/aparencia";
import { LogoAnimado } from "@/components/carregando";

export const metadata: Metadata = {
  title: { default: "AutoSyn", template: "%s · AutoSyn" },
  description: "Gerenciamento de oficina: check-list, orçamentos, ordens de serviço e acompanhamento.",
  applicationName: "AutoSyn",
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // O script põe data-tema/data-texto no <html> antes de pintar a página; por isso o aviso de hidratação é suprimido aqui.
    <html lang="pt-BR" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_APARENCIA }} />
      </head>
      <body className="min-h-full">
        {/* Abertura: a logo animada cobre a página até ela terminar de carregar (o script põe data-pronto no <html>). */}
        <div className="abertura" aria-hidden>
          <LogoAnimado className="logo-animado-grande" />
          <p className="text-sm font-medium">Carregando…</p>
        </div>
        <noscript>
          <style>{".abertura{display:none}"}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
