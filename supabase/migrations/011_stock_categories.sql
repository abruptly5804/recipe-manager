-- Réserves : catégories (épices, farines, huiles…) et nouvel espace « apéro » (sirops, bières, sodas, alcools…).
alter table public.stock_items add column if not exists category text;
alter table public.stock_items drop constraint if exists stock_items_place_check;
alter table public.stock_items add constraint stock_items_place_check check (place in ('congelateur', 'placard', 'apero'));
