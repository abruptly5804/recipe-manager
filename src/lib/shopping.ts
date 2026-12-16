import { supabase } from './supabase'
import { normalize } from './types'

export interface ShoppingItem {
  id: string
  label: string
  aisle: string | null
  recipe_id: string | null
  plan_day: string | null
  checked: boolean
  created_at: string
}

// Rayons, dans l'ordre d'un parcours de magasin. Le dernier sert de « fourre-tout ».
export const AISLES = [
  'Fruits et légumes', 'Boucherie, poisson', 'Crèmerie, œufs', 'Boulangerie', 'Épicerie',
  'Conserves, sauces', 'Épices, condiments', 'Surgelés', 'Boissons', 'Maison', 'Autre',
] as const

const KEYWORDS: Record<string, string[]> = {
  'Fruits et légumes': ['tomate', 'oignon', 'ail', 'echalote', 'carotte', 'courgette', 'aubergine', 'poivron', 'salade', 'laitue',
    'pomme de terre', 'patate', 'citron', 'pomme', 'poire', 'banane', 'orange', 'fraise', 'framboise', 'champignon', 'poireau',
    'epinard', 'brocoli', 'chou', 'concombre', 'avocat', 'persil', 'coriandre', 'basilic', 'menthe', 'ciboulette', 'thym frais',
    'gingembre', 'radis', 'celeri', 'potiron', 'butternut', 'courge', 'haricot vert', 'petits pois', 'mangue', 'kiwi', 'raisin'],
  'Boucherie, poisson': ['boeuf', 'bœuf', 'steak', 'hache', 'poulet', 'dinde', 'porc', 'veau', 'agneau', 'lardon', 'jambon',
    'saucisse', 'chorizo', 'bacon', 'viande', 'saumon', 'thon frais', 'cabillaud', 'crevette', 'poisson', 'moule', 'canard'],
  'Crèmerie, œufs': ['lait', 'beurre', 'creme', 'oeuf', 'œuf', 'fromage', 'mozzarella', 'parmesan', 'emmental', 'comte', 'cheddar',
    'yaourt', 'feta', 'chevre', 'ricotta', 'mascarpone', 'gruyere', 'raclette', 'reblochon', 'burrata'],
  'Boulangerie': ['pain', 'baguette', 'brioche', 'tortilla', 'wrap', 'pita', 'bun'],
  'Épicerie': ['farine', 'sucre', 'riz', 'pate', 'pâtes', 'spaghetti', 'penne', 'tagliatelle', 'lasagne', 'semoule', 'quinoa',
    'lentille', 'pois chiche', 'levure', 'chocolat', 'cacao', 'miel', 'confiture', 'cereales', 'flocon', 'avoine', 'amande',
    'noisette', 'noix', 'biscuit', 'chapelure', 'maizena', 'fecule', 'vanille'],
  'Conserves, sauces': ['concentre', 'coulis', 'pulpe', 'tomates pelees', 'conserve', 'bouillon', 'ketchup', 'mayonnaise',
    'moutarde', 'sauce soja', 'pesto', 'lait de coco', 'olive', 'cornichon', 'thon'],
  'Épices, condiments': ['sel', 'poivre', 'huile', 'huile d olive', 'huile d\'olive', 'vinaigre', 'epice', 'paprika', 'cumin', 'curry', 'curcuma', 'cannelle',
    'muscade', 'piment', 'herbes de provence', 'origan', 'thym', 'laurier', 'romarin', 'gingembre moulu'],
  'Surgelés': ['surgele', 'glace'],
  'Boissons': ['vin', 'biere', 'jus', 'eau gazeuse', 'cidre'],
}

// Devine le rayon d'un ingrédient à partir de mots-clés (le mot le plus long l'emporte : « lait de coco » avant « lait »).
export function guessAisle(label: string): string {
  const s = ` ${normalize(label).replace(/[^a-z0-9œ ]/g, ' ')} `
  let best: { aisle: string; len: number } | null = null
  for (const [aisle, words] of Object.entries(KEYWORDS)) {
    for (const w of words) {
      const k = normalize(w)
      if (s.includes(` ${k}`) && (!best || k.length > best.len)) best = { aisle, len: k.length }
    }
  }
  return best?.aisle ?? 'Autre'
}

// Clé de regroupement : l'ingrédient sans quantité ni unité, pour repérer les doublons.
export function ingredientKey(label: string): string {
  return normalize(label)
    .replace(/\(.*?\)/g, ' ')
    .replace(/^[\s\d.,/½¼¾-]+/, '')
    .replace(/^(g|kg|mg|ml|cl|dl|l|c\.?\s*a\.?\s*[cs]\.?|cuilleres?\s+a\s+(soupe|cafe)|cs|cc|pincees?|sachets?|boites?|tranches?|gousses?|brins?|bottes?|verres?|tasses?|pots?)\b\.?\s*/, '')
    .replace(/^(de |d'|du |des )/, '')
    .replace(/[^a-z0-9œ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const COLS = 'id, label, aisle, recipe_id, plan_day, checked, created_at'

export async function listShopping(): Promise<ShoppingItem[]> {
  const { data, error } = await supabase.from('shopping_items').select(COLS).order('created_at')
  if (error) throw error
  return data as ShoppingItem[]
}

export async function addShopping(items: { label: string; recipe_id?: string | null; plan_day?: string | null }[]): Promise<ShoppingItem[]> {
  if (!items.length) return []
  const rows = items.map((i) => ({ label: i.label.trim(), aisle: guessAisle(i.label), recipe_id: i.recipe_id ?? null, plan_day: i.plan_day ?? null }))
  const { data, error } = await supabase.from('shopping_items').insert(rows).select(COLS)
  if (error) throw error
  return data as ShoppingItem[]
}

export async function updateShopping(id: string, patch: Partial<Pick<ShoppingItem, 'checked' | 'aisle' | 'label'>>) {
  const { error } = await supabase.from('shopping_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function removeShopping(ids: string[]) {
  if (!ids.length) return
  const { error } = await supabase.from('shopping_items').delete().in('id', ids)
  if (error) throw error
}
