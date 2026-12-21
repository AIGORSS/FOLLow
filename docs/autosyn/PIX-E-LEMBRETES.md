# Como usar, Pix no link do cliente e lembrete automático de revisão

## "Como usar esta tela"
- Botão no menu lateral (computador) e ícone ▶ no topo (celular).
- Abre o vídeo do perfil no trecho da tela atual (`src/lib/ajuda.ts`, regras por rota e perfil).
- Vídeos em `public/ajuda/{dono,balcao,mecanico,cliente}.mp4` (versões leves, sem som, com o nome de cada etapa na tela) e capas `.jpg`.
- Para trocar um vídeo: gere o `.mp4` novo com o mesmo nome e ajuste os tempos dos capítulos em `src/lib/ajuda.ts`.

## Pix no link do cliente
- Ajustes › Dados da oficina › "Pix no link do cliente": tipo da chave, chave, nome e cidade do recebedor.
- O link `/a/<token>` mostra o QR Code e o "copia e cola" com o saldo em aberto (aprovado − pago) e o botão "Pagar R$ X com Pix" no topo.
- O código é um BR Code estático (padrão do Banco Central), gerado no servidor do app (`src/lib/pix.ts`). O dinheiro cai direto na conta da oficina, sem taxa.
- "Já paguei: avisar a oficina": registra no histórico, manda notificação para dono e balcão e mostra um aviso na aba Entrega. O aviso some quando a oficina registra um pagamento.
- O banco não avisa o app do pagamento (Pix estático). Para baixa automática seria preciso um provedor com Pix dinâmico (Asaas, Mercado Pago, Efí…).

## Lembrete automático de revisão
- Ajustes › Dados da oficina › Pós-venda: "Lembrar a revisão automaticamente" e quantos dias antes (0 a 30).
- Todo dia às 8h (agendamento `lembretes-revisao` em `vercel.json` → `/api/rotina/lembretes-revisao`):
  - marca os lembretes do dia (`lembretes_revisao_do_dia`), sem repetir e ignorando carros que voltaram à oficina;
  - a equipe (dono e balcão) recebe uma notificação "N lembretes de revisão para hoje", que abre o Pós-venda com o botão do WhatsApp;
  - clientes com e-mail recebem o lembrete por e-mail (precisa de `RESEND_API_KEY` e `EMAIL_REMETENTE` na Vercel); o cartão do Pós-venda mostra "Lembrete enviado por e-mail em…".
- Com a agenda online ligada, a mensagem traz o link para o cliente escolher o horário.
- WhatsApp sem toque nenhum: só pela API oficial do WhatsApp Business (Meta), paga por mensagem.
