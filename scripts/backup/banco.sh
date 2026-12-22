#!/usr/bin/env bash
# Cópia do banco (dados das oficinas, contas e registro das fotos), criptografada.
# Uso: SUPABASE_DB_URL=... BACKUP_SENHA=... scripts/backup/banco.sh <pasta-de-saída>
# Restauração: docs/autosyn/BACKUP.md
set -euo pipefail
saida="${1:?informe a pasta de saída}"
: "${SUPABASE_DB_URL:?falta SUPABASE_DB_URL}"
: "${BACKUP_SENHA:?falta BACKUP_SENHA}"
if [ "${#BACKUP_SENHA}" -lt 24 ]; then echo "BACKUP_SENHA precisa ter 24 caracteres ou mais." >&2; exit 1; fi

umask 077
mkdir -p "$saida"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
dia="$(TZ=America/Sao_Paulo date +%F)"

# public = dados do app; auth = contas e senhas (hash); storage = registro dos arquivos.
pg_dump "$SUPABASE_DB_URL" --format=custom --compress=9 \
  --schema=public --schema=auth --schema=storage --file="$tmp/banco.dump"

# Confere se a cópia abre e não veio vazia.
tabelas="$(pg_restore --list "$tmp/banco.dump" | grep -c " TABLE DATA " || true)"
if [ "$tabelas" -lt "${MINIMO_TABELAS:-30}" ]; then
  echo "Cópia suspeita: só $tabelas tabelas com dados." >&2; exit 1
fi

arquivo="$saida/autosyn-banco-$dia.dump.gpg"
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 \
  --symmetric --cipher-algo AES256 --output "$arquivo" "$tmp/banco.dump" 3<<<"$BACKUP_SENHA"

# Prova de que a senha abre o arquivo antes de dar a cópia por boa.
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 --decrypt "$arquivo" 3<<<"$BACKUP_SENHA" \
  | cmp -s - "$tmp/banco.dump" || { echo "A cópia criptografada não confere." >&2; exit 1; }

echo "arquivo=$(basename "$arquivo")"
echo "tabelas=$tabelas"
echo "tamanho=$(du -h "$arquivo" | cut -f1)"
