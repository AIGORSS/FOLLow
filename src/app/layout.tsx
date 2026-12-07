import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SCRIPT_APARENCIA } from "@/lib/aparencia";

export const metadata: Metadata = {
  title: { default: "FOLLow", template: "%s · FOLLow" },
  description: "Gerenciamento de oficina: check-list, orçamentos, ordens de serviço e acompanhamento.",
  applicationName: "FOLLow",
};

export const viewport: Viewport = {
  themeColor: "#ea580c",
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
      <body className="min-h-full">{children}</body>
    </html>
  );
}
