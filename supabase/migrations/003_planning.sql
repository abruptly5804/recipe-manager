-- Étape 2 : planning des repas.
create table if not exists public.meal_plan (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  slot text not null check (slot in ('midi', 'soir')),
  recipe_id uuid references public.recipes (id) on delete cascade,
  note text,           -- texte libre : « restes », « resto », « raclette chez Paul »…
  servings smallint check (servings between 1 and 50),
  position int not null default 0,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (recipe_id is not null or coalesce(trim(note), '') <> '')
);
create index if not exists meal_plan_day_idx on public.meal_plan (day);
create index if not exists meal_plan_recipe_idx on public.meal_plan (recipe_id);

grant select, insert, update, delete on public.meal_plan to authenticated;
revoke all on public.meal_plan from anon;
alter table public.meal_plan enable row level security;

drop policy if exists "membres lisent" on public.meal_plan;
drop policy if exists "membres écrivent" on public.meal_plan;
create policy "membres lisent" on public.meal_plan for select to authenticated using (public.is_member());
create policy "membres écrivent" on public.meal_plan for all to authenticated
  using (public.is_member()) with check (public.is_member());
