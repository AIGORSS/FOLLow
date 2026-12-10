import "server-only";
import { emailConfigurado, enviarResend } from "@/lib/notificacoes-email";
import { formatarTelefone } from "@/lib/validacao";

/** Quem recebe os pedidos de acesso: PLATAFORMA_EMAIL (pode ter mais de um, separados por vírgula). */
export function emailsPlataforma(): string[] {
  return (process.env.PLATAFORMA_EMAIL ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
}

type Pedido = {
  oficina: string; nome: string; email: string; telefone: string; cidade: string; mensagem: string; origem: string;
};

export function textoPedidoAcesso(p: Pedido): { assunto: string; texto: string } {
  const linhas = [
    `Nova oficina pedindo acesso ao AutoSyn.`,
    ``,
    `Oficina: ${p.oficina}`,
    `Cidade: ${p.cidade}`,
    `Responsável: ${p.nome}`,
    `E-mail: ${p.email || "—"}`,
    `WhatsApp: ${formatarTelefone(p.telefone)}`,
  ];
  if (p.mensagem) linhas.push(``, `Sobre a oficina: ${p.mensagem}`);
  linhas.push(``, `Para liberar ou recusar: ${p.origem}/plataforma`);
  return { assunto: `Pedido de acesso: ${p.oficina} (${p.cidade})`, texto: linhas.join("\n") };
}

/** Avisa a plataforma que uma oficina pediu acesso. Sem e-mail configurado, só registra no log. */
export async function avisarPedidoAcesso(p: Pedido) {
  const para = emailsPlataforma();
  if (!emailConfigurado() || !para.length) {
    console.warn("[acesso] pedido de acesso sem aviso por e-mail (configure RESEND_API_KEY, EMAIL_REMETENTE e PLATAFORMA_EMAIL)");
    return;
  }
  const { assunto, texto } = textoPedidoAcesso(p);
  for (const e of para) {
    const falha = await enviarResend(e, assunto, texto);
    if (falha) console.error("[acesso] e-mail do pedido não enviado", falha);
  }
}

export function textoDecisao(d: { oficina: string; nome: string | null; liberada: boolean; motivo: string; origem: string }) {
  const ola = d.nome ? `Olá, ${d.nome.split(" ")[0]}!` : "Olá!";
  if (d.liberada) {
    return {
      assunto: `${d.oficina} já pode usar o AutoSyn`,
      texto: [
        ola, ``,
        `O acesso da oficina ${d.oficina} ao AutoSyn foi liberado.`,
        `Entre com o seu e-mail e senha: ${d.origem}/entrar`,
        ``,
        `Dica: em Equipe você convida o balcão e os mecânicos.`,
      ].join("\n"),
    };
  }
  return {
    assunto: `Pedido de acesso da ${d.oficina}`,
    texto: [
      ola, ``,
      `Não conseguimos liberar agora o acesso da oficina ${d.oficina} ao AutoSyn.`,
      ...(d.motivo ? [`Motivo: ${d.motivo}`] : []),
    ].join("\n"),
  };
}

/** Avisa o responsável que a oficina foi liberada (ou recusada). Devolve um erro legível ou null. */
export async function avisarDecisao(para: string | null, d: Parameters<typeof textoDecisao>[0]): Promise<string | null> {
  if (!para) return "A oficina não tem responsável com e-mail.";
  if (!emailConfigurado()) return "E-mail não configurado no servidor: avise o responsável pelo WhatsApp.";
  const { assunto, texto } = textoDecisao(d);
  return enviarResend(para, assunto, texto);
}
