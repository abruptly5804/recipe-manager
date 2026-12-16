-- Schéma de l'appli recettes (étape 1). À exécuter dans Supabase > SQL Editor.

-- Qui a le droit d'utiliser l'appli : ajoutez vos deux adresses e-mail.
create table if not exists public.allowed_emails (
  email text primary key
);
-- insert into public.allowed_emails (email) values ('vous@exemple.fr'), ('conjointe@exemple.fr');

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.allowed_emails
    where lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  ingredients text[] not null default '{}',
  steps text[] not null default '{}',
  servings text,
  prep_minutes int,
  cook_minutes int,
  source_type text not null default 'autre'
    check (source_type in ('livre', 'site', 'familywall', 'perso', 'autre')),
  source text,            -- ex. "Tartes salées, p. 42"
  source_url text,
  photo_url text,
  tags text[] not null default '{}',
  rating smallint check (rating between 1 and 5),
  notes text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists recipes_tags_idx on public.recipes using gin (tags);

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

grant select, insert, update, delete on public.recipes to authenticated;
revoke all on public.recipes from anon;
revoke all on public.allowed_emails from anon, authenticated;

alter table public.recipes enable row level security;
alter table public.allowed_emails enable row level security;

drop policy if exists "membres lisent" on public.recipes;
drop policy if exists "membres écrivent" on public.recipes;
create policy "membres lisent" on public.recipes for select to authenticated using (public.is_member());
create policy "membres écrivent" on public.recipes for all to authenticated
  using (public.is_member()) with check (public.is_member());

-- Photos des recettes
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

drop policy if exists "membres envoient des photos" on storage.objects;
create policy "membres envoient des photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member());
drop policy if exists "membres suppriment des photos" on storage.objects;
create policy "membres suppriment des photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_member());
