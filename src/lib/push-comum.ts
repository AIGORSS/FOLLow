/** Partes das notificações push usadas no servidor e no navegador (sem segredos). */

export type InscricaoPush = { endpoint: string; p256dh: string; auth: string };

export type ItemFilaPush = {
  id: string;
  titulo: string;
  corpo: string;
  url: string;
  tag: string | null;
  created_at: string;
  inscricoes: InscricaoPush[];
};

export type PayloadPush = { title: string; body: string; url: string; tag?: string; timestamp: number };

/** O que vai para o aparelho. Só caminhos do próprio app são aceitos como destino do toque. */
export function montarPayloadPush(item: Pick<ItemFilaPush, "titulo" | "corpo" | "url" | "tag" | "created_at">): PayloadPush {
  const url = item.url.startsWith("/") && !item.url.startsWith("//") ? item.url : "/";
  const quando = Date.parse(item.created_at);
  return {
    title: item.titulo,
    body: item.corpo,
    url,
    ...(item.tag ? { tag: item.tag } : {}),
    timestamp: Number.isFinite(quando) ? quando : Date.now(),
  };
}

/** Chave pública VAPID (base64url) no formato que o navegador pede. */
export function base64UrlParaBytes(texto: string): Uint8Array<ArrayBuffer> {
  const base64 = (texto + "=".repeat((4 - (texto.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const bruto = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bruto.length));
  for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
  return bytes;
}

export function bytesParaBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bruto = "";
  for (const b of arr) bruto += String.fromCharCode(b);
  return btoa(bruto).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export type SituacaoAparelho =
  | "sem-suporte"        // navegador sem Web Push
  | "iphone-instalar"    // iPhone/iPad no Safari: só funciona no app instalado na tela de início
  | "bloqueado"          // a pessoa negou a permissão
  | "pronto";            // pode ativar

/** O que este aparelho permite, a partir do navegador. */
export function situacaoAparelho(a: {
  agente: string; instalado: boolean; temServiceWorker: boolean; temPush: boolean; temNotificacao: boolean;
  permissao: "default" | "granted" | "denied" | null;
}): SituacaoAparelho {
  const ehApple = /iPhone|iPad|iPod/i.test(a.agente) || (/Macintosh/i.test(a.agente) && /Mobile\//i.test(a.agente));
  if (ehApple && !a.instalado) return "iphone-instalar";
  if (!a.temServiceWorker || !a.temPush || !a.temNotificacao) return "sem-suporte";
  if (a.permissao === "denied") return "bloqueado";
  return "pronto";
}
