-- Livro de Receitas da Família: cada um ganha o seu avatar de massinha.
-- Rode este arquivo uma vez no SQL Editor do Supabase, depois do 0004 (rodar de novo volta todos para a massinha).
-- O avatar é escolhido pelo primeiro nome do perfil (o nome da conta Google);
-- quem quiser outro troca na página Perfil.

create or replace function public.avatar_da_familia(nome text) returns text
language sql immutable set search_path = public as $$
  select case
    when primeiro = 'lucas' then 'familia:lucas'
    when primeiro like 'mari%' then 'familia:mari'
    when primeiro = 'luciane' then 'familia:luciane'
    when primeiro = 'carlos' then 'familia:carlos'
  end
  from (select lower(extensions.unaccent(split_part(trim(nome), ' ', 1))) as primeiro) as n;
$$;

-- Quem já entrou: troca o avatar atual pelo de massinha (uma vez só).
update public.perfis
set avatar_url = public.avatar_da_familia(nome)
where public.avatar_da_familia(nome) is not null
  and avatar_url is distinct from public.avatar_da_familia(nome)
  and coalesce(avatar_url, '') not like 'familia:%';

-- Quem entrar pela primeira vez já chega com o seu avatar.
create or replace function public.entrar_na_familia() returns boolean
language plpgsql security definer set search_path = public as $$
declare
  usuario auth.users;
  nome_completo text;
begin
  select * into usuario from auth.users where id = auth.uid();
  if usuario is null
     or not exists (select 1 from public.convites where email = lower(usuario.email)) then
    return false;
  end if;

  nome_completo := coalesce(usuario.raw_user_meta_data ->> 'full_name',
                            usuario.raw_user_meta_data ->> 'name',
                            split_part(usuario.email, '@', 1));

  insert into public.perfis (id, nome, avatar_url)
  values (
    usuario.id,
    nome_completo,
    coalesce(public.avatar_da_familia(nome_completo), usuario.raw_user_meta_data ->> 'avatar_url')
  )
  on conflict (id) do nothing;
  return true;
end;
$$;

revoke execute on function public.entrar_na_familia() from anon;
