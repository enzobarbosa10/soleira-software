-- Diz por que um link de agendamento não abre, sem revelar de quem ele é:
-- 'nao_encontrado' (endereço errado), 'fechado' (existe, mas está desligado) ou 'aberto'.
-- Função à parte para não mudar o retorno de agenda_publica, que o site publicado usa.
create function public.estado_do_link(p_slug text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select case when p.link_ativo then 'aberto' else 'fechado' end
    from public.profissionais p where p.slug = lower(p_slug)), 'nao_encontrado')
$$;
revoke all on function public.estado_do_link(text) from public;
grant execute on function public.estado_do_link(text) to anon, authenticated;
