#!/usr/bin/env bash
# Sobe um Postgres temporário, aplica stub do Supabase + migrações e roda os testes de RLS.
set -euo pipefail
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
export PATH="$PGBIN:$PATH"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
trap 'pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
initdb -D "$TMP/data" -U postgres -A trust >/dev/null
pg_ctl -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null
PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -q -v ON_ERROR_STOP=1)
"${PSQL[@]}" -f "$DIR/tests/stub_auth.sql"
for f in "$DIR"/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -o /dev/null -f "$DIR/tests/rls_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE: +)?//"
"${PSQL[@]}" -o /dev/null -f "$DIR/tests/storage_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE: +)?//"
"${PSQL[@]}" -o /dev/null -f "$DIR/tests/pix_lembrete_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE: +)?//"
"${PSQL[@]}" -o /dev/null -f "$DIR/tests/seguranca_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE: +)?//"
"${PSQL[@]}" -o /dev/null -f "$DIR/tests/demo_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE: +)?//"
"${PSQL[@]}" -o /dev/null -f "$DIR/tests/backup_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE: +)?//"
"${PSQL[@]}" -o /dev/null -f "$DIR/tests/asaas_test.sql" 2>&1 | sed -E "s/^psql:[^ ]+ (NOTICE: +)?//"
