import "server-only";
import { randomUUID } from "node:crypto";
import type { VeiculoApi } from "@/lib/placa";

// CONSULTA_PLACA_API_URL só existe para testes locais com um servidor falso.
const base = () => process.env.CONSULTA_PLACA_API_URL ?? "https://consultadeplaca.net/api/v1";

/** A consulta automática só existe com a chave configurada no servidor. */
export const consultaPlacaConfigurada = () => Boolean(process.env.CONSULTA_PLACA_API_KEY);

/** Máximo de consultas pagas por oficina por dia (proteção de custo). */
export const limiteDiario = () => {
  const n = Number(process.env.CONSULTA_PLACA_LIMITE_DIA);
  return Number.isInteger(n) && n > 0 ? n : 50;
};

export type RespostaApi =
  | { tipo: "encontrado"; veiculo: VeiculoApi }
  | { tipo: "nao_encontrado" }
  | { tipo: "erro"; mensagem: string };

const MENSAGENS: Record<string, string> = {
  insufficient_balance: "O saldo da consulta de placa acabou. Recarregue em consultadeplaca.net.",
  daily_limit_exceeded: "O limite diário de gasto da chave de consulta de placa foi atingido.",
  service_unavailable: "O serviço de consulta de placa está fora do ar. Tente de novo em alguns minutos ou preencha à mão.",
  rate_limited: "Muitas consultas seguidas. Aguarde alguns segundos e tente de novo.",
  invalid_api_key: "A chave da consulta de placa é inválida. Confira a configuração.",
  api_key_revoked: "A chave da consulta de placa foi revogada. Gere outra no painel do serviço.",
  api_key_expired: "A chave da consulta de placa venceu. Gere outra no painel do serviço.",
  validation_failed: "Placa inválida.",
};

/**
 * Consulta uma placa no serviço (cobrado por consulta concluída).
 * Repete uma vez, com a mesma chave de idempotência, se a conexão falhar — assim nunca cobra duas vezes.
 */
export async function consultarPlacaApi(placa: string): Promise<RespostaApi> {
  const chave = process.env.CONSULTA_PLACA_API_KEY;
  if (!chave) return { tipo: "erro", mensagem: "A consulta automática de placa não está configurada." };
  const idempotencia = randomUUID();

  for (let tentativa = 0; tentativa < 2; tentativa++) {
    let r: Response;
    try {
      r = await fetch(`${base()}/lookups`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${chave}`,
          Accept: "application/json",
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencia,
        },
        body: JSON.stringify({ plate: placa }),
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      continue; // queda de conexão ou tempo esgotado: tenta de novo com a mesma chave
    }
    const corpo = (await r.json().catch(() => null)) as
      | { result?: string; vehicle?: VeiculoApi | null; code?: string }
      | null;
    if (r.status === 409 || (r.status >= 500 && !corpo?.code)) {
      await new Promise((ok) => setTimeout(ok, 2000));
      continue;
    }
    if (r.ok && corpo?.result === "found" && corpo.vehicle) return { tipo: "encontrado", veiculo: corpo.vehicle };
    if (r.ok && corpo?.result === "not_found") return { tipo: "nao_encontrado" };
    const codigo = corpo?.code ?? "";
    console.error("consulta de placa falhou", r.status, codigo);
    return { tipo: "erro", mensagem: MENSAGENS[codigo] ?? "Não foi possível consultar a placa agora. Preencha os dados à mão." };
  }
  return { tipo: "erro", mensagem: "O serviço de consulta de placa não respondeu. Tente de novo ou preencha à mão." };
}
