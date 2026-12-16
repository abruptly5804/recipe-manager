-- Étape 1b : catégories et sous-catégories de recettes.
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  parent_id uuid references public.categories (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique nulls not distinct (parent_id, name)
);

alter table public.recipes
  add column if not exists category_id uuid references public.categories (id) on delete set null;
create index if not exists recipes_category_idx on public.recipes (category_id);

grant select, insert, update, delete on public.categories to authenticated;
revoke all on public.categories from anon;
alter table public.categories enable row level security;

drop policy if exists "membres lisent" on public.categories;
drop policy if exists "membres écrivent" on public.categories;
create policy "membres lisent" on public.categories for select to authenticated using (public.is_member());
create policy "membres écrivent" on public.categories for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- Catégories de départ (modifiables ensuite dans l'appli)
with parents as (
  insert into public.categories (name) values
    ('Plats'), ('Desserts'), ('Pâtes'), ('Garnitures'), ('Sauces')
  on conflict do nothing
  returning id, name
)
insert into public.categories (name, parent_id)
select c.child, p.id from parents p
join (values
  ('Pâtes', 'Pizza'), ('Pâtes', 'Wraps'), ('Pâtes', 'Buns'), ('Pâtes', 'Tarte'),
  ('Garnitures', 'Pizza'), ('Garnitures', 'Wraps'), ('Garnitures', 'Burger')
) as c(parent, child) on c.parent = p.name
on conflict do nothing;
