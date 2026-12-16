-- Étape 3 : liste de courses partagée.
create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  label text not null check (trim(label) <> ''),   -- « 200 g de farine »
  aisle text,                                        -- rayon (deviné, modifiable)
  recipe_id uuid references public.recipes (id) on delete set null,  -- recette d'origine
  plan_day date,                                     -- jour du planning d'origine
  checked boolean not null default false,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists shopping_items_checked_idx on public.shopping_items (checked);

grant select, insert, update, delete on public.shopping_items to authenticated;
revoke all on public.shopping_items from anon;
alter table public.shopping_items enable row level security;

drop policy if exists "membres lisent" on public.shopping_items;
drop policy if exists "membres écrivent" on public.shopping_items;
create policy "membres lisent" on public.shopping_items for select to authenticated using (public.is_member());
create policy "membres écrivent" on public.shopping_items for all to authenticated
  using (public.is_member()) with check (public.is_member());
