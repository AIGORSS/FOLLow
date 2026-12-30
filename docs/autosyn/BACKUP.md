# Backup gratuito diário

Enquanto o Supabase estiver no plano gratuito (que não tem backup), há duas cópias possíveis:

| Cópia | O quê | Quando | Guardado por | Onde | Situação |
|---|---|---|---|---|---|
| **Principal (Vercel)** | Banco inteiro: oficinas, clientes, OS, financeiro, contas de acesso (com 2FA) e o registro das fotos | Todo dia às 02:37 (Brasília) | 30 dias | Vercel → Storage → `autosyn-backups` (privado) → `banco/AAAA-MM-DD.bkp` | **Ligada** |
| Extra (GitHub) | Banco (`pg_dump`) e, aos domingos, fotos e vídeos | Todo dia às 03:17 | 30 / 14 dias | GitHub → Actions → "Backup diário" | Desligada até alguém pôr os segredos |

## Backup principal (Vercel)

- A rota `/api/rotina/backup` lê o banco tabela por tabela (funções `backup_tabelas` e `backup_linhas`, só a chave do servidor chama), compacta, **cifra com AES-256-GCM** usando `BACKUP_SENHA` e guarda no Vercel Blob **privado**. Cópias com mais de 30 dias são apagadas.
- Antes de guardar, a cópia é aberta de volta e comparada. Se algo falhar, aparece um alerta em **/plataforma/seguranca** (e por e-mail, quando o Resend estiver ligado). O mesmo painel mostra a data da última cópia.
- Variáveis na Vercel (já criadas): `BACKUP_SENHA`, `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET`, `SUPABASE_SECRET_KEY`.
- **Guarde a senha fora da Vercel.** Vercel → projeto → Settings → Environment Variables → `BACKUP_SENHA` → mostrar valor → copie para o seu gerenciador de senhas. Se a conta da Vercel se perder, as cópias e a senha vão junto: vale baixar uma cópia por mês para o seu computador.
- Fotos e vídeos **não** entram (o espaço grátis do Blob é 1 GB). Para eles, use o backup extra do GitHub ou o plano Pro do Supabase.
- Rodar na hora: `curl -H "Authorization: Bearer $CRON_SECRET" https://autosyn.vercel.app/api/rotina/backup`.

### Restaurar a partir da Vercel

1. Vercel → Storage → `autosyn-backups` → Browser → `banco/` → baixe o arquivo do dia (`.bkp`).
2. Confira o que tem dentro:
   ```bash
   BACKUP_SENHA='...' node scripts/backup/abrir.mjs 2027-01-15.bkp --resumo
   ```
3. Gere o SQL e rode no banco (Supabase → SQL Editor, ou `psql`):
   ```bash
   BACKUP_SENHA='...' node scripts/backup/abrir.mjs 2027-01-15.bkp > restaurar.sql
   psql "$URL_DO_BANCO" -f restaurar.sql
   ```
   - **Atenção:** por padrão o SQL **apaga o conteúdo atual** de cada tabela copiada e põe o da cópia (tudo numa transação: se der erro, nada muda).
   - `--so public.clientes,public.veiculos` limita a algumas tabelas; `--so public` só os dados do app; `--somar` só acrescenta as linhas que faltam, sem apagar nada (bom para recuperar algo apagado por engano).
   - `--json` devolve a cópia aberta, para procurar um registro à mão.
4. **Desastre (projeto novo):** crie o projeto no Supabase, aplique as migrações de `supabase/migrations` em ordem, rode o `restaurar.sql` completo (ele traz também as contas de acesso, então todos entram com a mesma senha) e troque `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `SUPABASE_SECRET_KEY` na Vercel. As fotos precisam vir do backup extra (GitHub), se ele estiver ligado.

Testado: cópia de um banco com dados restaurada em outro banco vazio deixou as 51 tabelas com conteúdo idêntico, e os contadores de id continuam de onde pararam.

## Backup extra (GitHub, opcional)

- Tudo sai **criptografado (AES-256)** com a senha `BACKUP_SENHA` do GitHub. O repositório é público e qualquer conta do GitHub consegue baixar os artefatos, mas sem a senha o arquivo não serve para nada.
- Sem os segredos, o fluxo só registra um aviso e não faz nada (não falha nem manda e-mail).
- Antes de guardar, cada cópia é conferida: ela abre, não veio vazia e a senha decifra o arquivo.
- Arquivos: `.github/workflows/backup.yml`, `scripts/backup/banco.sh` e `scripts/backup/arquivos.mjs`.

### Ativar (uma vez)

No GitHub: repositório → **Settings → Secrets and variables → Actions → New repository secret**.

| Segredo | Valor |
|---|---|
| `SUPABASE_DB_URL` | Supabase → botão **Connect** → **Session pooler** (porta 5432), com a senha do banco no lugar de `[YOUR-PASSWORD]`. A conexão direta não funciona no GitHub, que não tem IPv6. |
| `BACKUP_SENHA` | Uma senha nova e longa (24 caracteres ou mais), gerada no gerenciador de senhas. |
| `SUPABASE_URL` | `https://gxlppouxgadlwgukkswi.supabase.co` (só para fotos e vídeos) |
| `SUPABASE_SECRET_KEY` | A mesma chave secreta que está na Vercel (só para fotos e vídeos) |

Depois: **Actions → Backup diário → Run workflow** (marque "Copiar também as fotos e vídeos") para testar na hora.

**Atenção:** o GitHub desliga agendamentos de repositórios públicos que passam 60 dias sem nenhum commit e avisa por e-mail. Se chegar esse e-mail, clique em reativar.

### Restaurar o backup do GitHub

Precisa do PostgreSQL 17 instalado no computador (`pg_restore` e `psql`) e do `gpg`.

#### 1. Baixar e abrir a cópia

Baixe o artefato em Actions (vem um `.zip`), extraia e rode:

```bash
gpg --decrypt autosyn-banco-AAAA-MM-DD.dump.gpg > banco.dump   # pede a BACKUP_SENHA
pg_restore --list banco.dump | head                             # confere o conteúdo
```

#### 2a. Recuperar alguns registros (apagou algo por engano)

Restaure num Postgres local e copie de lá só o que precisa:

```bash
createdb resgate
psql -d resgate -c "create role anon; create role authenticated; create role service_role;"
pg_restore -d resgate --no-owner --no-privileges banco.dump
psql -d resgate -c "select id, nome from public.clientes where oficina_id = '...'"
```

O aviso `schema "public" already exists` pode ser ignorado.

#### 2b. Desastre: recriar tudo num projeto Supabase novo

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
