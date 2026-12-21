import type { Instrumentation } from "next";

/** Erros do servidor em produção viram alerta no painel da plataforma (Plataforma → Segurança). */
export const onRequestError: Instrumentation.onRequestError = async (erro, pedido, contexto) => {
  if (process.env.VERCEL_ENV !== "production" || process.env.NEXT_RUNTIME !== "nodejs") return;
  const { registrarAlerta } = await import("@/lib/alertas");
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  const digest = typeof erro === "object" && erro !== null && "digest" in erro ? String(erro.digest) : "";
  await registrarAlerta({
    tipo: "erro",
    chave: `${contexto.routePath}:${digest || mensagem.slice(0, 80)}`,
    titulo: `Erro em ${contexto.routePath}`,
    detalhe: `${contexto.routeType} · ${pedido.method}\n${mensagem.slice(0, 500)}`,
  });
};
