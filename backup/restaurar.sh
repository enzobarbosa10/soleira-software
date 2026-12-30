#!/usr/bin/env bash
# Põe os dados de uma cópia aberta num banco que já tem as tabelas (supabase/migrations) e está vazio.
# Uso: DESTINO_URL=postgresql://... ./restaurar.sh banco.dump
set -euo pipefail
umask 077
: "${DESTINO_URL:?Falta DESTINO_URL}"
export PGCLIENTENCODING=UTF8
# Trava: nunca por cima de um banco em uso
usado=$(psql "$DESTINO_URL" -XAtc "select (select count(*) from auth.users) + (select count(*) from public.profissionais)")
[ "$usado" = 0 ] || { echo "ERRO: o destino já tem contas. Restaure num banco novo e vazio."; exit 1; }

pasta=$(mktemp -d)
trap 'rm -rf "$pasta"' EXIT
pg_restore --data-only --no-owner --schema=public --schema=auth --file="$pasta/tudo.sql" "$1"
# Do login entram só as tabelas que guardam contas; as de controle interno são do projeto novo
awk '
  /^COPY auth\./ { pula = ($0 !~ /^COPY auth\.(users|identities|mfa_factors) /) }
  !pula { print }
  /^\\\.\r?$/ { pula = 0 }
' "$pasta/tudo.sql" | grep -v "setval('auth\." | grep -v '^SET transaction_timeout' > "$pasta/dados.sql"
# replica: os gatilhos não rodam, então nada é criado nem versionado de novo. Tudo ou nada.
{ echo "set session_replication_role = replica;"; cat "$pasta/dados.sql"; } |
  psql "$DESTINO_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction -f - > /dev/null
echo "Dados restaurados. Compare a origem (se existir) e o destino com conferir.sql."
