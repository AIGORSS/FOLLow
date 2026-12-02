"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Atualiza a página pública de tempos em tempos e ao voltar para a aba. */
export function Recarregar({ segundos }: { segundos: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, segundos * 1000);
    const aoVoltar = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", aoVoltar); };
  }, [router, segundos]);
  return null;
}
