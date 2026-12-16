-- Liste de courses : quantité + unité, commentaire et photo propres à l'article.
alter table public.shopping_items add column if not exists quantity numeric check (quantity is null or quantity > 0);
alter table public.shopping_items add column if not exists unit text;
alter table public.shopping_items add column if not exists note text;
alter table public.shopping_items add column if not exists photo_url text;
