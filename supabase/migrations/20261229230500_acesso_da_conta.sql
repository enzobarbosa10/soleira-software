-- Recuperação de senha, verificação em duas etapas e pedido de encerramento da conta.
-- Nenhuma conta existente muda: tudo começa vazio e é opcional.
-- O que exige a chave secreta (gerar o link de senha, desligar as duas etapas) fica na Edge Function "conta".

-- ---------------------------------------------------------------
-- E-mail de recuperação. O login continua por usuário; este e-mail só recebe o link de senha.
-- "email" é o confirmado; "novo_email" espera a confirmação pelo link.
-- ---------------------------------------------------------------
create table public.recuperacao (
  profissional_id uuid primary key references public.profissionais (id) on delete cascade,
  email text check (char_length(email) <= 254),
  confirmado_em timestamptz,
  novo_email text check (char_length(novo_email) <= 254),
  -- SHA-256 do código do link: quem lê o banco não consegue usar o link
  token_hash text,
  token_expira timestamptz,
  check ((email is null) = (confirmado_em is null)),
  check ((novo_email is null) = (token_hash is null) and (novo_email is null) = (token_expira is null))
);
create index recuperacao_email on public.recuperacao (email);
create unique index recuperacao_token on public.recuperacao (token_hash);
alter table public.recuperacao enable row level security;
revoke all on public.recuperacao from public, anon, authenticated;
grant select (profissional_id, email, confirmado_em, novo_email, token_expira) on public.recuperacao to authenticated;
grant select, insert, update on public.recuperacao to service_role;
create policy "dona le" on public.recuperacao for select to authenticated
  using (profissional_id = (select auth.uid()));

-- Confirma pelo link do e-mail. Uso único: ao confirmar, o código some.
create function public.confirmar_email_recuperacao(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9_-]{43}$' then return false; end if;
  update public.recuperacao
    set email = novo_email, confirmado_em = now(), novo_email = null, token_hash = null, token_expira = null
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and token_expira > now();
  return found;
end;
$$;
revoke all on function public.confirmar_email_recuperacao(text) from public;
grant execute on function public.confirmar_email_recuperacao(text) to anon, authenticated;

-- Quem pode receber o link de senha: pelo usuário ou pelo e-mail já confirmado. Só para a Edge Function.
create function public.contas_para_recuperar(p_identificador text)
returns table (profissional_id uuid, login text, email text)
language sql stable security definer set search_path = '' as $$
  select r.profissional_id, u.email::text, r.email
  from public.recuperacao r join auth.users u on u.id = r.profissional_id
  where r.email is not null
    and (r.email = p_identificador or u.email = p_identificador || '@usuarios.soleira.invalid')
  limit 3
$$;
revoke all on function public.contas_para_recuperar(text) from public, anon, authenticated;
grant execute on function public.contas_para_recuperar(text) to service_role;

-- ---------------------------------------------------------------
-- Limite de tentativas. Só a Edge Function usa. A chave é o tipo + a conta, sem IP nem e-mail.
-- ---------------------------------------------------------------
create table public.tentativas (
  chave text primary key check (char_length(chave) <= 100),
  desde timestamptz not null,
  total integer not null
);
alter table public.tentativas enable row level security;
revoke all on public.tentativas from public, anon, authenticated, service_role;

-- true = pode seguir. Conta e confere no mesmo comando, então pedidos simultâneos não furam o teto.
create function public.contar_tentativa(p_chave text, p_maximo integer, p_minutos integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.tentativas as t (chave, desde, total) values (p_chave, now(), 1)
  on conflict (chave) do update
    set desde = case when t.desde < now() - make_interval(mins => p_minutos) then now() else t.desde end,
        total = case when t.desde < now() - make_interval(mins => p_minutos) then 1 else t.total + 1 end
    where t.total < p_maximo or t.desde < now() - make_interval(mins => p_minutos);
  return found;
end;
$$;
revoke all on function public.contar_tentativa(text, integer, integer) from public, anon, authenticated;
grant execute on function public.contar_tentativa(text, integer, integer) to service_role;

-- ---------------------------------------------------------------
-- Duas etapas: sessão completa = passou pelo código, ou a conta não tem duas etapas.
-- ---------------------------------------------------------------
create function public.sessao_completa() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified')
$$;
revoke all on function public.sessao_completa() from public, anon;
grant execute on function public.sessao_completa() to authenticated;

-- "restrictive" soma uma exigência às regras que já existem. Assim, só com a senha, nem a API entrega dados.
do $$
declare t text;
begin
  foreach t in array array['profissionais', 'disponibilidade', 'bloqueios', 'pacientes', 'sessoes', 'registros',
    'registros_versoes', 'rascunhos', 'pagamentos', 'documentos', 'modelos_documento', 'formularios',
    'modelos_formulario', 'assinaturas', 'assinatura_eventos', 'interesses_pro', 'feedbacks', 'recuperacao'] loop
    execute format('create policy "duas etapas" on public.%I as restrictive for all to authenticated
      using ((select public.sessao_completa())) with check ((select public.sessao_completa()))', t);
  end loop;
end $$;

-- Códigos de recuperação das duas etapas: só o SHA-256 fica no banco
create table public.codigos_2fa (
  profissional_id uuid not null references public.profissionais (id) on delete cascade,
  codigo_hash text not null check (codigo_hash ~ '^[0-9a-f]{64}$'),
  usado_em timestamptz,
  primary key (profissional_id, codigo_hash)
);
alter table public.codigos_2fa enable row level security;
revoke all on public.codigos_2fa from public, anon, authenticated;
grant select, update, delete on public.codigos_2fa to service_role;

-- Troca todos os códigos da conta. Só com o código do aplicativo já conferido nesta sessão.
create function public.guardar_codigos_2fa(p_hashes text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'exige duas etapas' using errcode = '42501';
  end if;
  if coalesce(array_length(p_hashes, 1), 0) <> 10 then
    raise exception 'são 10 códigos' using errcode = '22023';
  end if;
  delete from public.codigos_2fa where profissional_id = auth.uid();
  insert into public.codigos_2fa (profissional_id, codigo_hash) select auth.uid(), unnest(p_hashes);
end;
$$;
revoke all on function public.guardar_codigos_2fa(text[]) from public, anon;
grant execute on function public.guardar_codigos_2fa(text[]) to authenticated;

create function public.codigos_2fa_restantes() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.codigos_2fa where profissional_id = (select auth.uid()) and usado_em is null
$$;
revoke all on function public.codigos_2fa_restantes() from public, anon;
grant execute on function public.codigos_2fa_restantes() to authenticated;

-- ---------------------------------------------------------------
-- Pedido de encerramento. Só registra: nada é apagado, porque a regra de guarda do prontuário
-- ainda depende de confirmação jurídica.
-- ---------------------------------------------------------------
create table public.encerramentos (
  id uuid primary key default gen_random_uuid(),
  profissional_id uuid not null default auth.uid() references public.profissionais (id) on delete cascade,
  pedido_em timestamptz not null default now(),
  cancelado_em timestamptz
);
create unique index encerramentos_aberto on public.encerramentos (profissional_id) where cancelado_em is null;
alter table public.encerramentos enable row level security;
revoke all on public.encerramentos from public, anon, authenticated;
grant select on public.encerramentos to authenticated;
grant insert (profissional_id) on public.encerramentos to authenticated;
grant update (cancelado_em) on public.encerramentos to authenticated;
grant select, update on public.encerramentos to service_role;
create policy "dona le" on public.encerramentos for select to authenticated
  using (profissional_id = (select auth.uid()));
create policy "dona pede" on public.encerramentos for insert to authenticated
  with check (profissional_id = (select auth.uid()));
create policy "dona desiste" on public.encerramentos for update to authenticated
  using (profissional_id = (select auth.uid()) and cancelado_em is null)
  with check (profissional_id = (select auth.uid()));
create policy "duas etapas" on public.encerramentos as restrictive for all to authenticated
  using ((select public.sessao_completa())) with check ((select public.sessao_completa()));
