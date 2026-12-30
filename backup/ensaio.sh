#!/usr/bin/env bash
# Ensaio de recuperação: sobe um PostgreSQL novo e descartável nesta máquina, recria as tabelas pelas migrações,
# restaura a cópia e confere. Use só com cópia do banco de teste (dados fictícios).
# Uso: ./ensaio.sh copia.dump.cms chave-privada.pem origem.txt   (origem.txt = saída de conferir.sql na origem)
set -euo pipefail
umask 077
aqui=$(cd "$(dirname "$0")" && pwd)
copia=$1 chave=$2 origem=$3
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE PGOPTIONS PGSSLMODE
porta=54999
pasta=$(mktemp -d)
command -v cygpath > /dev/null && pasta=$(cygpath -m "$pasta")
trap 'pg_ctl -D "$pasta/pg" -m immediate stop > /dev/null 2>&1 || true; rm -rf "$pasta"' EXIT

bash "$aqui/abrir.sh" "$copia" "$chave" "$pasta/banco.dump"

initdb -D "$pasta/pg" -U postgres -A trust -E UTF8 --locale=C > /dev/null
pg_ctl -D "$pasta/pg" -o "-p $porta -c listen_addresses=127.0.0.1 -c fsync=off" -l "$pasta/pg.log" -w start > /dev/null
export DESTINO_URL="postgresql://postgres@127.0.0.1:$porta/postgres"

# O que um projeto novo do Supabase já traz pronto: papéis, extensões e as tabelas do login
psql "$DESTINO_URL" -X -q -v ON_ERROR_STOP=1 <<'SQL'
create role anon; create role authenticated; create role service_role bypassrls;
create role supabase_auth_admin; create role supabase_admin; create role dashboard_user; create role authenticator;
create schema extensions; grant usage on schema extensions to public;
create extension pgcrypto schema extensions;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
SQL
# O gatilho de auth.users chama uma função que só existe depois das migrações: esse erro é esperado aqui
pg_restore --schema-only --no-owner --schema=auth --file="$pasta/auth.sql" "$pasta/banco.dump"
{ echo "create schema if not exists auth;"; cat "$pasta/auth.sql"; } | psql "$DESTINO_URL" -X -q > /dev/null 2> "$pasta/auth.err" || true
psql "$DESTINO_URL" -X -q -c "grant usage on schema auth to anon, authenticated, service_role"

for m in "$aqui"/../supabase/migrations/*.sql; do
  psql "$DESTINO_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction -f "$m" > /dev/null
done
echo "Migrações aplicadas no banco novo."

bash "$aqui/restaurar.sh" "$pasta/banco.dump"

psql "$DESTINO_URL" -XqAt -f "$aqui/conferir.sql" | tr -d '\r' > "$pasta/destino.txt"
grep '|' "$origem" | tr -d '\r' > "$pasta/origem.txt"
diff "$pasta/origem.txt" "$pasta/destino.txt" && echo "Conteúdo idêntico em $(wc -l < "$pasta/destino.txt") tabelas."

# O isolamento entre contas precisa voltar junto com os dados
psql "$DESTINO_URL" -XqAt -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare dona uuid; total int; vistos int; alheios int;
begin
  select profissional_id into dona from public.pacientes limit 1;
  select count(*) into total from public.pacientes where profissional_id = dona;
  perform set_config('request.jwt.claims', json_build_object('sub', dona, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*), count(*) filter (where profissional_id <> dona) into vistos, alheios from public.pacientes;
  if vistos <> total or alheios <> 0 then raise exception 'RLS falhou depois da restauração'; end if;
end $$;
SQL
echo "RLS conferido no banco restaurado. ENSAIO OK."
