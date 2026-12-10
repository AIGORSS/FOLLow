# Colocar o AutoSyn no ar para oficinas reais

Guia do que configurar fora do código para receber oficinas de teste. Faça na ordem.

## 1. Endereço para divulgar

Use **https://fol-low.vercel.app**. Ele é público: quem não está logado vê a página de apresentação,
com os botões **Entrar** e **Criar conta**.

Os links compridos de prévia (`fol-low-git-…vercel.app` e `fol-…-aigorss-projects.vercel.app`) pedem
login na Vercel de propósito (Proteção de Deploy). Não mande esses links para as oficinas.

Quando tiver um domínio próprio (por exemplo `autosyn.com.br`), adicione em
Vercel → projeto fol-low → Settings → Domains, e depois atualize os itens 2 e 4 com o domínio novo.

## 2. Supabase: endereço do site para os e-mails de login

Supabase → Authentication → URL Configuration:

- **Site URL:** `https://fol-low.vercel.app`
- **Redirect URLs:** adicione `https://fol-low.vercel.app/**`

Sem isso, o link de confirmação de e-mail pode apontar para `localhost`.

## 3. E-mails de confirmação de conta (Supabase + Resend)

O envio de e-mail embutido do Supabase é só para teste: manda poucos e-mails por hora e
pode cair no spam. Para oficinas reais, ligue o Resend como servidor de e-mail do login:

1. Crie a conta em resend.com e verifique um domínio seu (Domains → Add domain, registros DNS).
   Sem domínio próprio, o Resend só envia para o seu próprio e-mail (serve só para testar).
2. Resend → API Keys → crie uma chave com permissão de envio.
3. Supabase → Authentication → Emails → SMTP Settings → **Enable custom SMTP**:
   - Host: `smtp.resend.com` · Porta: `465` · Usuário: `resend`
   - Senha: a chave de API do Resend
   - Remetente: por exemplo `AutoSyn <nao-responda@seu-dominio.com.br>`
4. Em Authentication → Emails → Templates, traduza o modelo **Confirm signup** se quiser
   (assunto sugerido: "Confirme seu e-mail no AutoSyn").

## 4. Vercel: variáveis do servidor

Vercel → projeto fol-low → Settings → Environment Variables (ambiente **Production**):

| Variável | Para quê | Exemplo |
|---|---|---|
| `RESEND_API_KEY` | enviar os e-mails do app (avisos, resumo diário, pedidos de acesso) | chave do Resend |
| `EMAIL_REMETENTE` | remetente desses e-mails | `AutoSyn <avisos@seu-dominio.com.br>` |
| `PLATAFORMA_EMAIL` | quem recebe os **pedidos de acesso** de oficinas novas (pode ter mais de um, separados por vírgula) | seu e-mail |
| `NEXT_PUBLIC_SITE_URL` | endereço usado nos links dos e-mails | `https://fol-low.vercel.app` |
| `CRON_SECRET` | protege as rotinas diárias | texto aleatório longo |
| `SUPABASE_SECRET_KEY` | rotinas diárias (limpeza de arquivos, fotos vencidas, resumo) e entrega das notificações no celular | Supabase → Settings → API Keys → secret |
| `VAPID_PUBLIC_KEY` | notificações no celular/computador (chave pública) | gere no botão **Gerar chaves** da tela /plataforma |
| `VAPID_PRIVATE_KEY` | notificações no celular/computador (chave privada; marque como Sensitive) | gerada junto com a pública |

Depois de salvar, faça um novo deploy (Deployments → ⋯ → Redeploy) para as variáveis valerem.

## 5. Liberação de uso das oficinas

- Toda oficina nova nasce **em análise**. O responsável cria a conta, confirma o e-mail e preenche
  o pedido (oficina, seu nome, WhatsApp, cidade). Enquanto estiver em análise, ninguém da oficina
  vê ou grava dados: o banco bloqueia.
- O aviso do pedido chega em `PLATAFORMA_EMAIL` com o link **/plataforma**.
- Em **/plataforma** você vê os pedidos, chama o responsável no WhatsApp e clica em **Liberar uso**
  ou **Recusar** (com motivo). O responsável recebe um e-mail com a decisão.
- Ao liberar, a oficina entra no **plano padrão** com o **teste grátis** (14 dias, ajustável).
- Quem pode abrir /plataforma fica na tabela `plataforma_admins` do banco (por e-mail confirmado).
  Para incluir outra pessoa, rode no Supabase → SQL Editor:
  `insert into public.plataforma_admins (email) values ('pessoa@exemplo.com');`

## 5.1 Painel da plataforma: planos, licenças e cobrança

O painel **/plataforma** é só seu (dono da plataforma) e fica separado do app da oficina. Abas:

- **Visão geral**: oficinas em dia, em teste, vencendo, vencidas e bloqueadas; receita mensal prevista
  e quanto entrou no mês. A lista "Precisam de atenção" tem o botão **Cobrar no WhatsApp**.
- **Oficinas**: filtro e busca. No detalhe de cada oficina: plano, validade (+7/+15/+30 dias ou sem
  vencimento), **registrar pagamento** (a validade avança N meses a partir do vencimento), bloquear/desbloquear
  com motivo, anotações internas, uso (usuários, atendimentos do mês, espaço) e histórico.
- **Pedidos de acesso**: liberar ou recusar oficinas novas.
- **Planos**: nome, preço, limites (usuários ativos, atendimentos por mês, espaço de fotos) e módulos
  (Financeiro, Estoque, Agenda online, Pós-venda, Indicadores). Um plano é o **padrão** das oficinas novas.
- **Regras e avisos**: dias de teste, aviso antes de vencer, dias de carência, o que acontece depois da
  carência (**só consulta** ou **bloqueio**) e o WhatsApp da AutoSyn que aparece para as oficinas.

Como a licença anda (recalculada de hora em hora pelo pg_cron e a cada alteração):
`teste/ativa` → `vencendo` (faixa amarela para o dono da oficina + aviso no celular) → `carência`
(faixa vermelha; você recebe aviso) → `só consulta` (ninguém da oficina cria ou edita; links dos
clientes continuam funcionando) ou `bloqueada` (a equipe vê a tela "Acesso suspenso"). Registrar o
pagamento volta tudo ao normal na hora. A cobrança é manual por enquanto; o pagamento automático entra depois.

## 6. Plano da Vercel

O plano gratuito (Hobby) serve para os testes. Quando houver cobrança das oficinas, os termos da
Vercel exigem o plano **Pro**: uso comercial não é permitido no Hobby.
