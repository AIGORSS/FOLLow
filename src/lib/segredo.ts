import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Confere o "Authorization: Bearer <CRON_SECRET>" das rotinas agendadas em tempo constante
 * (não revela, pelo tempo de resposta, quantos caracteres acertou).
 */
export function autorizadoPorSegredo(request: Request): boolean {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || segredo.length < 16) return false;
  const recebido = request.headers.get("authorization") ?? "";
  const h = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(h(recebido), h(`Bearer ${segredo}`));
}
