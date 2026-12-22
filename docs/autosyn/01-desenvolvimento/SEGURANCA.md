# Revisão de segurança — 10/12/2026

> **Atualização 21/12/2026:** verificação em duas etapas, admin da plataforma só com 2FA, proteção contra robôs,
> pausa de login, alertas e CSP estão em [../SEGURANCA.md](../SEGURANCA.md). Plano de incidente: [../PLANO-DE-INCIDENTE.md](../PLANO-DE-INCIDENTE.md).

## O que foi verificado

| Área | Resultado |
|---|---|
| Isolamento entre oficinas (RLS) | Todas as tabelas com RLS. As políticas passam por `oficina_atual()`/`papel_atual()`, que só respondem para oficina **liberada**. Testes de banco cobrem acesso cruzado entre oficinas. |
| Funções `security definer` (63) | Todas com `search_path` fixo. As 48 que um usuário logado chama conferem a oficina/papel de quem chama (`oficina_atual`, `papel_atual`, `auth.uid`, `eh_admin_plataforma`). As 15 abertas a visitantes só funcionam com o token do link (UUID aleatório) ou devolvem dados já públicos (política de privacidade). As internas não podem ser chamadas pela API. |
| Avisos do Supabase | Os avisos "Signed-In Users / Public Can Execute SECURITY DEFINER Function" são esperados (funções revisadas acima). |
| Dependências | `npm audit --omit=dev`: 0 vulnerabilidades. |
| Segredos no repositório | Nenhuma chave no código nem no histórico; só `.env.example` vazio. |
| Chave de serviço (ignora RLS) | Usada só nas 3 rotinas agendadas, protegidas por `CRON_SECRET`. |
| Redirecionamento após login | Só aceita caminhos internos (`/algo`), nunca outro site. |
| Conteúdo vindo de fora (fotos Wikimedia, logo, cor) | URLs e cores validadas no banco (só `upload.wikimedia.org`/`commons.wikimedia.org`, cor `#rrggbb`). |
| E-mails | Texto escapado antes de virar HTML. |

## Correções aplicadas

1. **Cabeçalhos de segurança em todas as páginas:** não abre dentro de outro site (`X-Frame-Options`,
   `frame-ancestors`), `nosniff`, HSTS, câmera e microfone só no próprio site, sem `X-Powered-By`.
2. **Links do cliente não vazam o token:** `/a`, `/o`, `/c`, `/ag` e `/assinar` com `Referrer-Policy: no-referrer`
   (ao tocar em "Falar no WhatsApp", o endereço com o token não vai junto).
3. **Segredo das rotinas comparado em tempo constante** e exigido com 16+ caracteres.
4. **Pedido de acesso só com e-mail confirmado** (`criar_oficina`).
5. `search_path` fixo na função de gatilho nova e política explícita "ninguém" em `plataforma_admins`.

## Agenda online (link público)

A página `/agendar/<link>` não exige login. Por isso as regras ficam no banco, e não só na tela:

- quem não está logado só consegue chamar três funções: ver a agenda, ver os horários livres e enviar o pedido. A tabela de agendamentos continua fechada;
- cada pedido é conferido no banco: oficina liberada e com a agenda ligada, horário dentro do expediente e com vaga, aceite do aviso de privacidade, WhatsApp, placa e tipo de atendimento válidos;
- pedidos da mesma oficina são processados um de cada vez, para duas pessoas não ficarem com a última vaga;
- limite de pedidos em aberto: 3 por WhatsApp e 60 por oficina. Isso impede que alguém lote a agenda com pedidos falsos;
- a página tem um campo escondido que só robôs preenchem;
- o link do pedido (`/ag/<token>`) mostra só o primeiro nome. O pedido não é ligado a um cliente ou veículo já cadastrado, para que digitar a placa de outra pessoa não revele dados do carro dela.

Se aparecer abuso de verdade, o próximo passo é um CAPTCHA (por exemplo, o Turnstile da Cloudflare) no envio do pedido.

## O que só o dono do projeto pode ligar (painel do Supabase)

- **Authentication → Providers → Email → Password:** mínimo de **8** caracteres, com letras e números.
- **Proteção contra senhas vazadas** (HaveIBeenPwned): disponível no plano Pro do Supabase.
- **Authentication → Rate Limits:** conferir os limites de cadastro e login (o padrão já é razoável).
- **Authentication → Attack Protection:** CAPTCHA no cadastro, se aparecerem cadastros falsos.
