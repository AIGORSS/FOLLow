# Colocar o AutoSyn no ar para oficinas reais

Guia do que configurar fora do código para receber oficinas de teste. Faça na ordem.

## 1. Endereço para divulgar

Use **https://autosyn.vercel.app**. Ele é público: quem não está logado vê a página de apresentação,
com os botões **Entrar** e **Criar conta**.

Os links compridos de prévia (`fol-low-git-…vercel.app` e `fol-…-aigorss-projects.vercel.app`) pedem
login na Vercel de propósito (Proteção de Deploy). Não mande esses links para as oficinas.

Quando tiver um domínio próprio (por exemplo `autosyn.com.br`), adicione em
Vercel → projeto fol-low → Settings → Domains, e depois atualize os itens 2 e 4 com o domínio novo.

## 2. Supabase: endereço do site para os e-mails de login

Supabase → Authentication → URL Configuration:

- **Site URL:** `https://autosyn.vercel.app`
- **Redirect URLs:** adicione `https://autosyn.vercel.app/**`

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
| `NEXT_PUBLIC_SITE_URL` | endereço usado nos links dos e-mails | `https://autosyn.vercel.app` |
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
  Para incluir ou remover pessoas use a aba **Equipe** do painel.

## 5.1 Painel da plataforma: planos, licenças e cobrança

O painel **/plataforma** é só seu (dono da plataforma) e fica separado do app da oficina. Abas:

- **Visão geral**: oficinas em dia, em teste, **a cobrar**, vencidas e bloqueadas; receita mensal (MRR, já
  com preços especiais e descontos) e quanto entrou no mês. Listas "Precisam de atenção" (com **Cobrar no
  WhatsApp**) e "Esfriando" (oficinas com saúde baixa).
- **Oficinas**: filtro, busca e nota de **saúde** (0–100: último acesso, atendimentos na semana, equipe usando,
  constância). No detalhe: plano e validade, **registrar pagamento**, **preço especial / desconto temporário /
  ciclo de cobrança** (mensal, trimestral, semestral, anual), **aplicar cupom**, gráfico de atendimentos por
  semana, indicação (quem indicou e quem ela indicou), equipe com último acesso, recibos dos pagamentos,
  bloqueio, anotações e histórico. No fim da página: **Entrar como suporte** (vê o app como o dono da oficina
  por até 2 horas, **só consulta**, com faixa vermelha e registro no histórico), **Exportar dados (JSON)** e
  **Encerrar a oficina** (apaga dados, fotos e logins da equipe; exige digitar o nome da oficina).
- **Cobranças**: quem vence nos próximos dias ou já venceu, com a mensagem pronta (valor do ciclo e chave Pix).
  Ao cobrar, a oficina sai da lista por 3 dias; o pagamento limpa a marca.
- **Financeiro**: MRR, ticket médio, a receber em 30 dias, inadimplência, novos pagantes e perdidas no mês,
  gráfico de 12 meses, formas de pagamento, lista de recebimentos com recibo e **exportar planilha (CSV)**.
- **Uso**: funil do teste grátis (liberadas → entraram → 1º atendimento → 1º orçamento → 1ª entrega →
  pagantes) em 30/90/180/365 dias, onde cada oficina em teste parou, e a saúde de todas.
- **Pedidos de acesso**: liberar ou recusar oficinas novas.
- **Planos e cupons**: nome, preço, limites e módulos; um plano é o **padrão** das oficinas novas. Cada plano
  pode aparecer (ou não) na página pública **/planos**, com destaque e ordem. Cupons: % de desconto por N meses,
  validade e limite de usos.
- **Avisos**: recados que aparecem no topo do app das oficinas (todas ou de um plano, ou só para os donos), com
  período, link e opção de notificação no celular. Mostra quantas pessoas já fecharam.
- **Regras**: dias de teste, aviso antes de vencer, carência, o que acontece depois (**só consulta** ou
  **bloqueio**), WhatsApp da AutoSyn, descontos por ciclo, **chave Pix**, nome/CPF-CNPJ do recibo e o bônus de
  **indicação** (meses grátis para quem indica quando a indicada faz o 1º pagamento).
- **Equipe**: administradores da plataforma (adicionar/remover) e **auditoria** de tudo o que foi feito no painel.

Para as oficinas: o dono vê em **Ajustes → Seu plano** os pagamentos com **recibo** e o **link de indicação**
(`/cadastro?ind=CÓDIGO`). O uso do app (um registro por pessoa por dia) alimenta a saúde e o funil.

Como a licença anda (recalculada de hora em hora pelo pg_cron e a cada alteração):
`teste/ativa` → `vencendo` (faixa amarela para o dono da oficina + aviso no celular) → `carência`
(faixa vermelha; você recebe aviso) → `só consulta` (ninguém da oficina cria ou edita; links dos
clientes continuam funcionando) ou `bloqueada` (a equipe vê a tela "Acesso suspenso"). Registrar o
pagamento volta tudo ao normal na hora. A cobrança é manual por enquanto; o pagamento automático entra depois.

## 6. Plano da Vercel

O plano gratuito (Hobby) serve para os testes. Quando houver cobrança das oficinas, os termos da
Vercel exigem o plano **Pro**: uso comercial não é permitido no Hobby.
