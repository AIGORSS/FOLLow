import { initBotId } from "botid/client/core";

// Proteção invisível contra robôs (Vercel BotID) nos formulários abertos ao público.
// O servidor confere com pareceRobo() (src/lib/robo.ts) nas ações destas páginas.
// Só na Vercel (fora dela o script da proteção não existe e o servidor não confere).
if (process.env.NEXT_PUBLIC_VERCEL_ENV) {
  const original = window.fetch.bind(window);
  let chegouAoServidor = false;
  window.fetch = (...args: Parameters<typeof fetch>) => {
    chegouAoServidor = true;
    return original(...args);
  };

  initBotId({
    protect: [
      { path: "/entrar", method: "POST" },
      { path: "/cadastro", method: "POST" },
      { path: "/demo", method: "POST" },
      { path: "/agendar/*", method: "POST" },
    ],
  });

  // Se o script da proteção não carregar (rede instável, bloqueador), o envio não fica travado:
  // segue sem a prova e o servidor responde com "recarregue a página".
  const comProtecao = window.fetch;
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    chegouAoServidor = false;
    try {
      return await comProtecao(...args);
    } catch (erro) {
      if (!chegouAoServidor) return original(...args);
      throw erro;
    }
  };
}
