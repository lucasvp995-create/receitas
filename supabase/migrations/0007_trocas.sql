-- Livro de Receitas da Família: "Trocar ingrediente".
-- Guarda as sugestões de troca que a IA já deu, para que a próxima pessoa que pedir
-- a troca do mesmo ingrediente na mesma receita, no mesmo país, veja na hora, sem custo.
-- Rode este arquivo no SQL Editor do Supabase. Pode rodar mais de uma vez,
-- e serve também para quem já rodou a primeira versão (sem a coluna "regiao").
create table if not exists public.trocas (
  receita_id uuid not null references public.receitas (id) on delete cascade,
  ingrediente text not null,
  regiao text not null default 'brasil',
  opcoes jsonb not null,
  criado_em timestamptz not null default now()
);

alter table public.trocas add column if not exists regiao text not null default 'brasil';
alter table public.trocas drop constraint if exists trocas_pkey;
alter table public.trocas add constraint trocas_pkey primary key (receita_id, ingrediente, regiao);

alter table public.trocas enable row level security;

drop policy if exists "a família vê as trocas" on public.trocas;
create policy "a família vê as trocas" on public.trocas
  for select to authenticated using (public.e_da_familia());

drop policy if exists "a família guarda trocas" on public.trocas;
create policy "a família guarda trocas" on public.trocas
  for insert to authenticated with check (public.e_da_familia());
