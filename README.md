# FOLLow

Sistema web (PWA) de gerenciamento de oficina mecânica: check-list de entrada, cotação de serviços, ordens de serviço e acompanhamento do veículo.

- [Plano de ação](docs/PLANO_DE_ACAO.md)

## Status

**Fase 1 — Fundação** ✅ login e cadastro, criação de oficina, convites de equipe com papéis (administrador, atendente, mecânico), clientes, veículos com busca por placa e isolamento de dados por oficina (Row Level Security).

**Fase 2 — Check-list de entrada** ✅ atendimentos numerados por oficina, check-list no celular (itens OK/avaria/ausente, km, combustível), mapa de avarias na silhueta do carro, fotos comprimidas no aparelho, assinatura do cliente na tela, salvamento automático, link público para o cliente (WhatsApp) com opção de imprimir/salvar em PDF, modelos de check-list configuráveis e dados da oficina.

Próximo: Fase 3 — orçamento e aprovação.

## Tecnologia

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth) · Zod · Vitest

## Como rodar

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Aplique as migrações de `supabase/migrations/` em ordem
   (SQL Editor do Supabase, ou `supabase db push` com a CLI). Elas criam também o
   bucket privado `checklists` no Storage.
3. Em **Authentication → URL Configuration**, defina o *Site URL* (ex.: `http://localhost:3000`)
   e adicione `http://localhost:3000/auth/confirm` às *Redirect URLs*.
4. Mantenha **Confirm email** ligado (Authentication → Providers → Email). Os convites
   de equipe dependem do e-mail confirmado.
5. Configure o ambiente e rode:

```bash
cp .env.example .env.local   # preencha URL e publishable key do projeto
npm install
npm run dev
```

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | Testes unitários (validações de CPF, CNPJ, placa, formulários) |
| `npm run test:db` | Sobe um Postgres temporário, aplica as migrações e testa as regras de acesso (RLS). Requer PostgreSQL instalado e usuário não-root |

## Estrutura

```
src/
  app/
    (auth)/        entrar, cadastro, ações de login
    (app)/         área logada: painel, atendimentos (check-list), clientes, veículos, ajustes, equipe
    c/[token]/     página pública do check-list para o cliente (sem login)
    bem-vindo/     criar oficina ou aceitar convite
    auth/confirm/  retorno do link de confirmação de e-mail
  components/      componentes de interface
  lib/             Supabase, sessão, validações, esquemas
  proxy.ts         renova a sessão e protege as rotas
supabase/
  migrations/      esquema do banco + RLS
  tests/           testes de RLS em Postgres puro
```

## Permissões

| Ação | Admin | Atendente | Mecânico |
|---|:-:|:-:|:-:|
| Ver clientes e veículos | ✅ | ✅ | ✅ |
| Cadastrar/editar clientes e veículos | ✅ | ✅ | — |
| Abrir atendimento e fazer check-list | ✅ | ✅ | — (só visualiza) |
| Editar modelos de check-list e dados da oficina | ✅ | — | — |
| Convidar e gerenciar equipe | ✅ | — | — |

## Check-list de entrada

- Depois de **assinado**, o check-list não pode mais ser alterado nem excluído (garantido no banco).
- Fotos e assinatura ficam em um bucket **privado**. O link enviado ao cliente (`/c/<token>`)
  mostra as imagens por meio de URLs assinadas válidas por 30 dias; depois disso, use
  **Renovar link** na tela do atendimento.
- Para o link público funcionar para clientes, o site precisa estar acessível sem login
  (domínio de produção; as prévias da Vercel ficam protegidas pela Vercel Authentication).
  Opcionalmente defina `NEXT_PUBLIC_SITE_URL` com o domínio final.

## Como funciona o convite de equipe

1. O administrador convida um e-mail em **Equipe**, escolhendo o perfil.
2. A pessoa cria a conta em `/cadastro` com esse e-mail, deixando o nome da oficina em branco, e confirma o e-mail.
3. Ao entrar, ela vê o convite e aceita.

O envio automático do convite por e-mail fica para uma fase seguinte.
