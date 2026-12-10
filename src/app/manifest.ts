import type { MetadataRoute } from "next";

/** Permite instalar o AutoSyn na tela inicial do celular (abre em tela cheia, como um app). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AutoSyn — Gestão de oficina",
    short_name: "AutoSyn",
    description: "Check-list, orçamentos, ordens de serviço e acompanhamento da oficina.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8fafc",
    theme_color: "#ea580c",
    lang: "pt-BR",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icone-mascaravel-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Novo atendimento", url: "/atendimentos/novo" },
      { name: "Pátio", url: "/patio" },
      { name: "Buscar", url: "/buscar" },
    ],
  };
}
