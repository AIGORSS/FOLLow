import type { NextConfig } from "next";

const supabase = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host;
  } catch {
    return "";
  }
})();

/**
 * De onde o navegador pode carregar cada coisa. Scripts só do próprio site (nenhum script de terceiros);
 * 'unsafe-inline' fica porque o Next.js e o tema claro/escuro usam scripts embutidos na página.
 * 'wasm-unsafe-eval' e blob: são da leitura de placa/painel (OCR roda no navegador).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob:" + (supabase ? ` https://${supabase}` : ""),
  "font-src 'self' data:",
  "connect-src 'self'" + (supabase ? ` https://${supabase} wss://${supabase}` : "") +
    " https://viacep.com.br https://commons.wikimedia.org https://upload.wikimedia.org",
  "frame-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
].join("; ");

/** Cabeçalhos de segurança de todas as páginas. */
const SEGURANCA = [
  // Ninguém pode abrir o app dentro de outro site (evita clique enganado na assinatura, aprovação etc.).
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Câmera (fotos/placa) e microfone (ditado) só no próprio site; o resto desligado.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
];

/** Links do cliente levam o token no endereço: nunca repassar o endereço a outros sites. */
const SEM_REFERENCIA = [{ key: "Referrer-Policy", value: "no-referrer" }];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:caminho*", headers: SEGURANCA },
      ...["/a/:token*", "/o/:token*", "/c/:token*", "/ag/:token*", "/assinar/:token*"].map((source) => ({
        source,
        headers: SEM_REFERENCIA,
      })),
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        // Arquivos do OCR (copiados de node_modules no build): mudam só com a versão do pacote.
        source: "/ocr/:arquivo*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
