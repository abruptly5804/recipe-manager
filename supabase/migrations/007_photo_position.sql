-- Cadrage de la photo d'une recette (CSS object-position, ex. « 50% 30% »), séparé téléphone / ordinateur.
alter table public.recipes add column if not exists photo_pos_mobile text;
alter table public.recipes add column if not exists photo_pos_desktop text;
