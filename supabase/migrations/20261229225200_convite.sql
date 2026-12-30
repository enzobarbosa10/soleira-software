-- Pedido de convite com nome e CRP (cidade é opcional). A função antiga, entrar_na_lista, continua
-- existindo: o site publicado ainda a usa enquanto a versão nova não sobe.
-- As duas somam no mesmo teto de 100 pedidos por hora, e nenhuma revela quem já estava na lista.
alter table public.lista_de_espera
  add column nome text check (char_length(nome) <= 120),
  add column crp text check (char_length(crp) <= 30),
  add column cidade text check (char_length(cidade) <= 80);

create function public.pedir_convite(p_email text, p_nome text, p_crp text, p_cidade text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_nome text := left(trim(coalesce(p_nome, '')), 120);
  v_crp text := left(trim(coalesce(p_crp, '')), 30);
begin
  if char_length(v_nome) < 2 or char_length(regexp_replace(v_crp, '\D', '', 'g')) < 4 then
    raise exception 'dados inválidos' using errcode = '22023';
  end if;
  perform public.entrar_na_lista(v_email); -- confere o e-mail, conta no teto e insere
  -- Quem já estava na lista só ganha o que faltava: ninguém troca os dados de outra pessoa
  update public.lista_de_espera l
    set nome = v_nome, crp = v_crp, cidade = nullif(left(trim(coalesce(p_cidade, '')), 80), '')
    where l.email = v_email and l.nome is null;
end;
$$;

revoke all on function public.pedir_convite(text, text, text, text) from public, authenticated;
grant execute on function public.pedir_convite(text, text, text, text) to anon;
