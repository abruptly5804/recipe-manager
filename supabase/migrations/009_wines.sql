-- Étape 6 : cave à vin.
create table if not exists public.wines (
  id uuid primary key default gen_random_uuid(),
  name text not null check (trim(name) <> ''),      -- cuvée ou nom sur l'étiquette
  producer text,                                     -- domaine, château
  color text not null default 'rouge' check (color in ('rouge', 'blanc', 'rose', 'effervescent', 'liquoreux')),
  region text,                                       -- Bourgogne, Loire…
  appellation text,                                  -- Saint-Émilion, Chablis…
  grapes text[] not null default '{}',               -- cépages
  vintage smallint check (vintage between 1900 and 2100),
  quantity smallint not null default 1 check (quantity >= 0),
  drink_from smallint check (drink_from between 1900 and 2200), -- à boire à partir de (année)
  drink_until smallint check (drink_until between 1900 and 2200), -- jusqu'à (année)
  pairings text[] not null default '{}',             -- accords : viande rouge, fromage…
  location text,                                     -- emplacement dans la cave
  price numeric check (price is null or price >= 0),
  rating smallint check (rating between 1 and 5),
  notes text,
  photo_url text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.wines to authenticated;
revoke all on public.wines from anon;
alter table public.wines enable row level security;

drop policy if exists "membres lisent" on public.wines;
drop policy if exists "membres écrivent" on public.wines;
create policy "membres lisent" on public.wines for select to authenticated using (public.is_member());
create policy "membres écrivent" on public.wines for all to authenticated
  using (public.is_member()) with check (public.is_member());
