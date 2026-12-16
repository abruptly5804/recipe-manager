# Nos recettes

Application de recettes partagée (web, téléphone, tablette), installable comme une appli (PWA).

- **Interface** : React + Vite + TypeScript, hébergée sur Vercel (ou Netlify).
- **Données** : Supabase (comptes, base Postgres, photos, fonction d'import par URL).

## Étapes

1. ✅ Recettes : fiches, tags, recherche, filtres, photo, source, import depuis un site.
2. Planning de la semaine.
3. Liste de courses générée depuis le planning.
4. Suggestions selon la saison et l'historique.

## Mise en place

### 1. Supabase
1. Créer un projet sur https://supabase.com (région Europe, ex. Paris `eu-west-3`).
2. SQL Editor : coller et exécuter `supabase/schema.sql`, puis ajouter vos e-mails :
   `insert into public.allowed_emails (email) values ('vous@exemple.fr'), ('conjointe@exemple.fr');`
3. Edge Functions : déployer `supabase/functions/import-recipe`
   (`npx supabase functions deploy import-recipe --project-ref <ref>`).
4. Récupérer l'URL du projet et la clé `anon` (Project Settings > API).

### 2. Interface
```bash
cp .env.example .env   # renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
npm install
npm run dev            # http://localhost:5173
npm run build          # produit dist/
```
Sur Vercel : importer le dépôt, ajouter les deux variables `VITE_…`, déployer.

### 3. Installer sur téléphone / tablette
- iPhone / iPad : ouvrir le site dans Safari > Partager > « Sur l'écran d'accueil ».
- Android : Chrome > menu > « Installer l'application ».

## Sécurité
- Seules les adresses présentes dans `allowed_emails` peuvent lire ou modifier les recettes
  (règles RLS dans la base, pas seulement dans l'interface).
- La clé `anon` est publique par conception : la protection repose sur ces règles.

## Tests
```bash
node --experimental-strip-types supabase/functions/import-recipe/parse.test.ts
```
