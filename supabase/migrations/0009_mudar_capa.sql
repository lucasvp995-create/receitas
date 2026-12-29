-- Livro de Receitas da Família: qualquer pessoa da família pode mudar a capa de uma receita.
-- A nova capa tem de ser uma foto que a própria pessoa enviou (ou que o app guardou para ela)
-- ou uma foto que alguém postou em "Na cozinha da família" para essa receita.
-- Rode este arquivo no SQL Editor do Supabase. Pode rodar mais de uma vez.
create or replace function public.mudar_capa(receita uuid, foto text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_da_familia() then
    return false;
  end if;
  if foto not like '%/storage/v1/object/public/fotos/' || auth.uid()::text || '/%'
     and not exists (select 1 from public.versoes v where v.receita_id = receita and v.foto_url = foto) then
    return false;
  end if;
  update public.receitas set foto_capa = foto where id = receita;
  return found;
end;
$$;

revoke execute on function public.mudar_capa(uuid, text) from public, anon;
grant execute on function public.mudar_capa(uuid, text) to authenticated;
