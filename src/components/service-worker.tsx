"use client";

import { useEffect } from "react";

/** Registra o service worker (reabrir o check-list sem internet). Só em produção. */
export function RegistrarServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

/** Na tela de entrar (depois de sair): apaga as páginas guardadas para uso offline. */
export function LimparPaginasOffline() {
  useEffect(() => {
    if ("caches" in window) void caches.delete("follow-paginas-v1").catch(() => {});
  }, []);
  return null;
}
