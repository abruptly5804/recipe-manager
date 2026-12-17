-- Étape 5 : réserves du foyer (congélateur et placards).
create table if not exists public.stock_items (
  id uuid primary key default gen_random_uuid(),
  place text not null check (place in ('congelateur', 'placard')),
  label text not null check (trim(label) <> ''),
  recipe_id uuid references public.recipes (id) on delete set null, -- plat congelé issu d'une recette
  portions smallint check (portions is null or portions >= 0),     -- congélateur : portions restantes
  frozen_on date,                                                   -- congélateur : date de congélation
  level text not null default 'ok' check (level in ('ok', 'bas', 'vide')), -- placards : en stock / bientôt fini / épuisé
  note text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists stock_items_place_idx on public.stock_items (place);

grant select, insert, update, delete on public.stock_items to authenticated;
revoke all on public.stock_items from anon;
alter table public.stock_items enable row level security;

drop policy if exists "membres lisent" on public.stock_items;
drop policy if exists "membres écrivent" on public.stock_items;
create policy "membres lisent" on public.stock_items for select to authenticated using (public.is_member());
create policy "membres écrivent" on public.stock_items for all to authenticated
  using (public.is_member()) with check (public.is_member());
