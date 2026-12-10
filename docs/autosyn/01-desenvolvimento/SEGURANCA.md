# Revisão de segurança — 10/12/2026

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

## O que só o dono do projeto pode ligar (painel do Supabase)

- **Authentication → Providers → Email → Password:** mínimo de **8** caracteres, com letras e números.
- **Proteção contra senhas vazadas** (HaveIBeenPwned): disponível no plano Pro do Supabase.
- **Authentication → Rate Limits:** conferir os limites de cadastro e login (o padrão já é razoável).
- **Authentication → Attack Protection:** CAPTCHA no cadastro, se aparecerem cadastros falsos.
