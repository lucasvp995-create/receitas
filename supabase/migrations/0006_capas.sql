-- Livro de Receitas da Família: fotos para as receitas que foram salvas sem foto.
-- Deixa qualquer pessoa da família pôr a foto do link original numa receita que ainda
-- não tem foto (só quem adicionou a receita pode editá-la; isto é a exceção).
-- Rode este arquivo no SQL Editor do Supabase. Pode rodar mais de uma vez.
create or replace function public.por_capa(receita uuid, foto text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_da_familia()
     or foto not like '%/storage/v1/object/public/fotos/' || auth.uid()::text || '/%' then
    return false;
  end if;
  update public.receitas set foto_capa = foto where id = receita and foto_capa is null;
  return found;
end;
$$;

revoke execute on function public.por_capa(uuid, text) from public, anon;
grant execute on function public.por_capa(uuid, text) to authenticated;
