-- « Ça va avec » : associations choisies à la main (ex. Tartiflette ↔ Salade verte). Lues dans les deux sens.
alter table public.recipes add column if not exists pairs uuid[] not null default '{}';
