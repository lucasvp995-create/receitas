-- Livro de Receitas da Família: de quem é a receita ("Receita de Joshua Weissman").
-- Rode este arquivo no SQL Editor do Supabase, depois do 0003. Pode rodar mais de uma vez.
alter table public.receitas add column if not exists credito text
  check (credito is null or length(trim(credito)) between 1 and 120);
