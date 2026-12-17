-- Réserves : quantité en stock et conditionnement d'achat (ex. œufs vendus par 6).
alter table public.stock_items add column if not exists quantity numeric check (quantity is null or quantity >= 0);
alter table public.stock_items add column if not exists unit text;       -- '' = pièces, g, kg, ml, cl, L
alter table public.stock_items add column if not exists pack_size numeric check (pack_size is null or pack_size > 0);
