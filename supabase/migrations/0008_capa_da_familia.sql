-- Livro de Receitas da Família: a primeira foto da família vira a capa.
-- Receitas sem foto ganham uma foto ilustrativa (achada na internet, guardada como
-- ".../ilustrativa-..."). Quando alguém da família posta uma foto do prato que fez,
-- ela toma o lugar da ilustrativa. Uma foto de capa da família nunca é trocada.
-- Rode este arquivo no SQL Editor do Supabase. Pode rodar mais de uma vez.
create or replace function public.capa_da_familia(receita uuid, foto text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_da_familia()
     or foto not like '%/storage/v1/object/public/fotos/' || auth.uid()::text || '/%' then
    return false;
  end if;
  update public.receitas set foto_capa = foto
   where id = receita and (foto_capa is null or foto_capa like '%/ilustrativa-%');
  return found;
end;
$$;

revoke execute on function public.capa_da_familia(uuid, text) from public, anon;
grant execute on function public.capa_da_familia(uuid, text) to authenticated;
