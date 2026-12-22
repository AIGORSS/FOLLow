import "server-only";
import { checkBotId } from "botid/server";

/**
 * Confere se o envio do formulário veio de um robô (Vercel BotID, invisível para a pessoa).
 * As rotas protegidas ficam em src/instrumentation-client.ts. Só funciona na Vercel: fora dela
 * (desenvolvimento, testes) e se o serviço falhar, não bloqueia ninguém.
 */
export async function pareceRobo(): Promise<boolean> {
  if (process.env.VERCEL !== "1") return false;
  try {
    const { isBot } = await checkBotId();
    return isBot;
  } catch {
    console.warn("[robo] verificação indisponível; envio liberado");
    return false;
  }
}
