-- Uma linha por tabela: quantas linhas e uma impressão digital do conteúdo. Não mostra dado de ninguém.
-- Rode na origem e no destino e compare: psql URL -XAt -f conferir.sql
set timezone = 'UTC';
select format(
  'select %L, count(*), coalesce(md5(string_agg(md5(t::text), '''' order by md5(t::text))), ''vazia'') from %I.%I t;',
  schemaname || '.' || tablename, schemaname, tablename)
from pg_tables
where schemaname = 'public' or (schemaname = 'auth' and tablename in ('users', 'identities', 'mfa_factors'))
order by 1
\gexec
