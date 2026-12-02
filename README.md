# FOLLow

Sistema web (PWA) de gerenciamento de oficina mecânica: check-list de entrada, cotação de serviços, ordens de serviço e acompanhamento do veículo.

- [Plano de ação](docs/PLANO_DE_ACAO.md)

## Status

**Fase 1 — Fundação** ✅ login e cadastro, criação de oficina, convites de equipe com papéis (administrador, atendente, mecânico), clientes, veículos com busca por placa e isolamento de dados por oficina (Row Level Security).

Próximo: Fase 2 — check-list de entrada.

## Tecnologia

Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth) · Zod · Vitest

## Como rodar

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Aplique a migração `supabase/migrations/20261202000000_fundacao.sql`
   (SQL Editor do Supabase, ou `supabase db push` com a CLI).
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
    (app)/         área logada: painel, clientes, veículos, equipe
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
| Convidar e gerenciar equipe | ✅ | — | — |

## Como funciona o convite de equipe

1. O administrador convida um e-mail em **Equipe**, escolhendo o perfil.
2. A pessoa cria a conta em `/cadastro` com esse e-mail, deixando o nome da oficina em branco, e confirma o e-mail.
3. Ao entrar, ela vê o convite e aceita.

O envio automático do convite por e-mail fica para uma fase seguinte.
