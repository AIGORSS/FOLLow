# Backup gratuito diário

Enquanto o Supabase estiver no plano gratuito (que não tem backup), o GitHub faz uma cópia por dia.

| O quê | Quando | Guardado por | Onde |
|---|---|---|---|
| Banco (oficinas, clientes, OS, financeiro, contas de acesso, registro das fotos) | Todo dia às 03:17 (Brasília) | 30 dias | GitHub → Actions → "Backup diário" → artefato `banco-AAAA-MM-DD` |
| Fotos, vídeos e assinaturas | Domingos (ou à mão) | 14 dias | Artefato `arquivos-AAAA-MM-DD` |

- Tudo sai **criptografado (AES-256)** com a senha `BACKUP_SENHA`. O repositório é público e qualquer conta do GitHub consegue baixar os artefatos, mas sem a senha o arquivo não serve para nada.
- **Guarde a senha num gerenciador de senhas.** Sem ela, nenhuma cópia pode ser aberta, nem por você.
- Antes de guardar, cada cópia é conferida: ela abre, não veio vazia e a senha decifra o arquivo.
- Se o backup falhar, o GitHub manda e-mail para a conta que ativou o fluxo.
- Arquivos: `.github/workflows/backup.yml`, `scripts/backup/banco.sh` e `scripts/backup/arquivos.mjs`.

## Ativar (uma vez)

No GitHub: repositório → **Settings → Secrets and variables → Actions → New repository secret**.

| Segredo | Valor |
|---|---|
| `SUPABASE_DB_URL` | Supabase → botão **Connect** → **Session pooler** (porta 5432), com a senha do banco no lugar de `[YOUR-PASSWORD]`. A conexão direta não funciona no GitHub, que não tem IPv6. |
| `BACKUP_SENHA` | Uma senha nova e longa (24 caracteres ou mais), gerada no gerenciador de senhas. |
| `SUPABASE_URL` | `https://gxlppouxgadlwgukkswi.supabase.co` (só para fotos e vídeos) |
| `SUPABASE_SECRET_KEY` | A mesma chave secreta que está na Vercel (só para fotos e vídeos) |

Depois: **Actions → Backup diário → Run workflow** (marque "Copiar também as fotos e vídeos") para testar na hora.

**Atenção:** o GitHub desliga agendamentos de repositórios públicos que passam 60 dias sem nenhum commit e avisa por e-mail. Se chegar esse e-mail, clique em reativar.

## Restaurar

Precisa do PostgreSQL 17 instalado no computador (`pg_restore` e `psql`) e do `gpg`.

### 1. Baixar e abrir a cópia

Baixe o artefato em Actions (vem um `.zip`), extraia e rode:

```bash
gpg --decrypt autosyn-banco-AAAA-MM-DD.dump.gpg > banco.dump   # pede a BACKUP_SENHA
pg_restore --list banco.dump | head                             # confere o conteúdo
```

### 2a. Recuperar alguns registros (apagou algo por engano)

Restaure num Postgres local e copie de lá só o que precisa:

```bash
createdb resgate
psql -d resgate -c "create role anon; create role authenticated; create role service_role;"
pg_restore -d resgate --no-owner --no-privileges banco.dump
psql -d resgate -c "select id, nome from public.clientes where oficina_id = '...'"
```

O aviso `schema "public" already exists` pode ser ignorado.

### 2b. Desastre: recriar tudo num projeto Supabase novo

Use a URL de conexão do projeto novo (Connect → Session pooler) em `$NOVO`. **A ordem importa:**

```bash
# 1) contas de acesso (o projeto novo já tem as tabelas de login)
pg_restore -d "$NOVO" --data-only --schema=auth banco.dump
# 2) tabelas, funções, regras de acesso e dados do app
pg_restore -d "$NOVO" --no-owner --schema=public banco.dump
# 3) registro dos arquivos e regras de acesso às fotos
pg_restore -d "$NOVO" --data-only --schema=storage banco.dump
pg_restore --list banco.dump | grep -E " POLICY storage " > politicas.txt
pg_restore -d "$NOVO" -L politicas.txt banco.dump
```

Depois:

1. **Arquivos:** abra a cópia com `gpg --decrypt autosyn-arquivos-AAAA-MM-DD.tar.gpg | tar -x -C arquivos/` e suba cada pasta (`checklists/…`) para o bucket de mesmo nome no projeto novo, mantendo os caminhos.
2. **Vercel:** troque `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SECRET_KEY` pelos do projeto novo e publique de novo.
3. **Supabase → Authentication:** configure de novo Site URL, Redirect URLs, e-mail (SMTP) e as políticas de senha.
4. **Rotinas agendadas (pg_cron):** confira em Database → Cron jobs se as rotinas das migrações estão lá.

Esse caminho foi testado localmente (banco simulado): voltaram dados, contas, as 234 funções e as 90 regras de acesso. **Faça um ensaio num projeto de teste antes de precisar de verdade.**

## Limites

- Volta o banco como estava **na madrugada** (perde o que foi feito no dia). Para voltar até o minuto exato, só com o PITR do plano Pro.
- Fotos e vídeos só semanalmente.
- Quando o Supabase for para o Pro, os backups diários gerenciados entram. Este backup pode continuar como uma segunda cópia, fora do Supabase.
