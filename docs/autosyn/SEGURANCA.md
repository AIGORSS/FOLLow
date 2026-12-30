# Segurança da AutoSyn

O que protege a plataforma, onde fica cada coisa e o que depende de configuração.

## Contas e login

| Proteção | Onde | Como funciona |
|---|---|---|
| Verificação em duas etapas (TOTP) | `/seguranca`, `/verificar`, `src/app/seguranca/mfa-actions.ts` | Qualquer usuário pode ativar com Google Authenticator, Microsoft Authenticator ou Authy. Depois de ativada, o login pede o código. |
| 2FA aplicada no banco | `public.mfa_pendente()`, `oficina_atual()`, `papel_atual()` | Quem tem fator verificado e entrou só com a senha (`aal1`) não enxerga nada da oficina, nem chamando a API direto. |
| Admin da plataforma só com 2FA | `public.eh_admin_plataforma()` exige `aal2` | Sem a segunda etapa, `/plataforma` manda ativar (`/seguranca?para=plataforma`) ou digitar o código. O modo suporte também exige `aal2`. |
| Senha forte em contas novas e trocas | `src/lib/senha.ts` | Mínimo de 10 caracteres, letras e números, sem senhas comuns, sem e-mail ou nome. Senhas antigas continuam entrando. |
| Pausa após senhas erradas | `public.login_pausado()`, `src/lib/tentativas-login.ts` | 5 erros do mesmo e-mail no mesmo IP em 15 min pausam novas tentativas dali por 15 min. E-mail e IP ficam só como hash, por 1 dia. |
| Sair de todos os aparelhos | `/seguranca` | Encerra todas as sessões da conta (celular perdido, senha que pode ter vazado). |

**Perdeu o celular da 2FA:** o suporte confere a identidade da pessoa e remove o fator no painel do Supabase (Authentication → Users → usuário → MFA factors). Para o próprio admin da plataforma, faça isso direto no painel do Supabase.

## Robôs

- **Vercel BotID** (invisível, gratuito) em `/entrar`, `/cadastro`, `/demo` e `/agendar/*`. As rotas ficam em `src/instrumentation-client.ts` e a conferência no servidor em `src/lib/robo.ts`.
- Só roda na Vercel. Em desenvolvimento não bloqueia ninguém.
- **Agenda online e demonstração** só pelo servidor: as funções `solicitar_agendamento` e `demo_criar` não podem ser chamadas pela API pública; o site chama com a chave do servidor depois de conferir que é uma pessoa.

## Funções abertas a visitantes

Só as que os links do cliente precisam: acompanhamento, orçamento, check-list, assinatura, agenda (consulta), Pix, pesquisa, política de privacidade, planos públicos e foto de serviço. Todas validam o token do link por dentro.

Funções novas **não** ficam abertas a visitantes por padrão (`alter default privileges ... revoke execute on functions from anon`). Para abrir uma, conceda `grant execute ... to anon` de propósito.

## Cabeçalhos (next.config.ts)

- **CSP:** scripts só do próprio site (sem scripts de terceiros); conexões só com o Supabase do projeto, ViaCEP e Wikimedia; o site não abre dentro de outros sites.
- HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (câmera e microfone só no próprio site).
- Links do cliente (`/a`, `/o`, `/c`, `/ag`, `/assinar`) não passam o endereço para outros sites.

## Alertas (Plataforma → Segurança)

- **Erros do servidor em produção** (`src/instrumentation.ts`) viram alerta. Repetidos somam no mesmo alerta. O texto passa por `semDadosPessoais()` (tira e-mails, ids, tokens e números longos).
- **Senhas erradas:** 20 ou mais na mesma conta em 1 hora, ou 200 ou mais no site todo, viram alerta.
- **Sair de todos os aparelhos** gera um registro.
- Com e-mail configurado (Resend), cada alerta novo vai por e-mail para os administradores da plataforma (`plataforma_admins` + `PLATAFORMA_EMAIL`), no máximo a cada 6 horas por alerta.
- Alertas resolvidos são apagados depois de 90 dias (rotina diária "privacidade").
- A aba também mostra o que falta configurar no servidor (sem mostrar valores).

## Depende de configuração (fora do código)

| Item | Onde | Por quê |
|---|---|---|
| `CRON_SECRET` | Vercel → Settings → Environment Variables | Sem ele, nenhuma rotina agendada roda. |
| `RESEND_API_KEY` + `EMAIL_REMETENTE` | Vercel (domínio verificado no Resend) | E-mails, incluindo os alertas. |
| Proteção contra senhas vazadas | Supabase → Authentication → Policies (plano Pro) | Recusa senhas que já apareceram em vazamentos. |
| Senha mínima 10 no Supabase | Supabase → Authentication → Policies | Mesma regra do site também na API. |
| Backups diários / PITR | Supabase plano Pro | Recuperar dados depois de um erro grave. Enquanto isso: [backup gratuito diário na Vercel](./BACKUP.md). |
| 2FA nas contas de Vercel, Supabase, GitHub e domínio | Cada serviço | Quem entra nessas contas leva tudo. |

## Plano de incidente

Veja [PLANO-DE-INCIDENTE.md](./PLANO-DE-INCIDENTE.md).
