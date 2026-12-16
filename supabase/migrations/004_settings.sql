-- Réglages partagés du foyer + repas supplémentaires dans le planning.
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.settings to authenticated;
revoke all on public.settings from anon;
alter table public.settings enable row level security;
drop policy if exists "membres lisent" on public.settings;
drop policy if exists "membres écrivent" on public.settings;
create policy "membres lisent" on public.settings for select to authenticated using (public.is_member());
create policy "membres écrivent" on public.settings for all to authenticated
  using (public.is_member()) with check (public.is_member());

alter table public.meal_plan drop constraint if exists meal_plan_slot_check;
alter table public.meal_plan add constraint meal_plan_slot_check
  check (slot in ('matin', 'midi', 'gouter', 'soir'));
