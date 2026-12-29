-- Livro de Receitas da Família: o tipo de cada receita (Massas, Carnes, Bolos, Sucos...),
-- para navegar no capítulo como no iFood. A IA preenche o tipo das receitas que já existem,
-- e qualquer pessoa da família pode corrigir um tipo errado, em qualquer receita.
-- Rode este arquivo no SQL Editor do Supabase. Pode rodar mais de uma vez.
alter table public.receitas add column if not exists tipo text;

create index if not exists receitas_secao_tipo on public.receitas (secao, tipo);

-- Recebe uma lista [{"id": "...", "tipo": "massas"}, ...] e devolve quantas mudaram.
create or replace function public.definir_tipos(lista jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare
  mudadas integer;
begin
  if not public.e_da_familia() then
    return 0;
  end if;
  update public.receitas r
     set tipo = nullif(trim(item->>'tipo'), '')
    from jsonb_array_elements(lista) item
   where r.id = (item->>'id')::uuid
     and r.tipo is distinct from nullif(trim(item->>'tipo'), '');
  get diagnostics mudadas = row_count;
  return mudadas;
end;
$$;

revoke execute on function public.definir_tipos(jsonb) from public, anon;
grant execute on function public.definir_tipos(jsonb) to authenticated;
