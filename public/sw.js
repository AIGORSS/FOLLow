/* FOLLow — service worker: permite reabrir o check-list sem internet.
 * - Arquivos do app (/_next/static) e do OCR (/ocr): guardados no primeiro uso.
 * - Páginas de check-list: rede primeiro; sem internet, a última versão aberta neste aparelho.
 * - Ao sair (tela de entrar), apaga as páginas guardadas.
 * Nada mais é interceptado (dados, ações e Supabase vão direto para a rede). */
const ESTATICOS = "follow-estaticos-v1";
const PAGINAS = "follow-paginas-v1";
const ROTA_CHECKLIST = /^\/atendimentos\/[^/]+\/checklist\/?$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const nome of await caches.keys()) if (![ESTATICOS, PAGINAS].includes(nome)) await caches.delete(nome);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/ocr/")) {
    event.respondWith((async () => {
      const cache = await caches.open(ESTATICOS);
      const guardado = await cache.match(req);
      if (guardado) return guardado;
      const resp = await fetch(req);
      if (resp.ok) cache.put(req, resp.clone());
      return resp;
    })());
    return;
  }

  if (req.mode !== "navigate") return;
  if (url.pathname === "/entrar" || url.pathname.startsWith("/auth")) {
    event.waitUntil(caches.delete(PAGINAS));
    return;
  }
  if (!ROTA_CHECKLIST.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(PAGINAS);
    try {
      const resp = await fetch(req);
      if (resp.ok && !resp.redirected) await cache.put(req, resp.clone());
      return resp;
    } catch {
      const guardado = await cache.match(req);
      if (guardado) return guardado;
      return new Response(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>Sem internet</title><body style="font-family:system-ui;padding:24px;color:#0f172a">' +
        "<h1>Sem internet</h1><p>Este check-list ainda não foi aberto neste aparelho. Conecte-se e abra uma vez; " +
        "depois ele funciona mesmo sem sinal.</p></body>",
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
      );
    }
  })());
});
