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
  quantity: number | null
  unit: string | null
  note: string | null
  photo_url: string | null
}

// Unités proposées ; « » = nombre d'unités (3 carottes).
export const UNITS = ['', 'g', 'kg', 'ml', 'cl', 'L', 'paquet', 'boîte', 'bouteille', 'sachet', 'botte', 'tranche'] as const

export function formatQuantity(it: Pick<ShoppingItem, 'quantity' | 'unit'>): string {
  if (!it.quantity) return ''
  const n = String(it.quantity).replace('.', ',')
  if (!it.unit) return `${n} ×`
  const plural = it.quantity > 1 && !['g', 'kg', 'ml', 'cl', 'L'].includes(it.unit) ? 's' : ''
  return `${n} ${it.unit}${plural}`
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

// Rayons du foyer (ordre du magasin) et rayon retenu pour chaque produit, partagés dans la table settings.
const AISLES_KEY = 'courses:rayons'
const MEMORY_KEY = 'courses:memoire'
export const OTHER = 'Autre'

async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await supabase.from('settings').select('value').eq('key', key).maybeSingle()
  return (data?.value as T) ?? fallback
}
async function setSetting(key: string, value: unknown) {
  const { error } = await supabase.from('settings').upsert({ key, value, updated_at: new Date().toISOString() })
  if (error) throw error
}

// « Autre » reste toujours présent, en dernier.
export async function getAisles(): Promise<string[]> {
  const list = await getSetting<string[]>(AISLES_KEY, [...AISLES])
  return [...(Array.isArray(list) ? list : [...AISLES]).filter((a) => a !== OTHER), OTHER]
}
export async function saveAisles(list: string[]) {
  await setSetting(AISLES_KEY, list.filter((a) => a !== OTHER))
}

// Emoji de chaque rayon : choisi par vous (settings « courses:emojis »), sinon deviné d'après le nom.
const EMOJIS_KEY = 'courses:emojis'
const DEFAULT_EMOJIS: [string, string][] = [
  ['fruit', '🥕'], ['legume', '🥕'], ['boucherie', '🥩'], ['viande', '🥩'], ['poisson', '🐟'], ['cremerie', '🧀'],
  ['fromage', '🧀'], ['oeuf', '🥚'], ['boulangerie', '🥖'], ['pain', '🥖'], ['conserve', '🥫'], ['sauce', '🥫'],
  ['epice', '🧂'], ['condiment', '🧂'], ['surgele', '🧊'], ['boisson', '🧃'], ['vin', '🍷'], ['maison', '🧽'],
  ['entretien', '🧽'], ['menage', '🧽'], ['hygiene', '🧴'], ['beaute', '🧴'], ['puericulture', '🍼'], ['bebe', '🍼'],
  ['animal', '🐾'], ['animaux', '🐾'], ['petit-dejeuner', '🥣'], ['cereale', '🥣'], ['sucre', '🍬'], ['biscuit', '🍪'],
  ['apero', '🥨'], ['bio', '🌱'], ['epicerie', '🛒'], ['traiteur', '🥗'], ['frais', '🥛'], ['lait', '🥛'],
  ['papeterie', '✏️'], ['pharmacie', '💊'], ['autre', '📦'],
]
export type AisleEmojis = Record<string, string>
export function aisleEmoji(aisle: string, custom: AisleEmojis = {}): string {
  if (custom[aisle] !== undefined) return custom[aisle]
  const n = normalize(aisle)
  return DEFAULT_EMOJIS.find(([k]) => n.includes(k))?.[1] ?? '🛒'
}
export async function getAisleEmojis(): Promise<AisleEmojis> {
  const m = await getSetting<AisleEmojis>(EMOJIS_KEY, {})
  return m && typeof m === 'object' && !Array.isArray(m) ? m : {}
}
export async function saveAisleEmojis(m: AisleEmojis) {
  await setSetting(EMOJIS_KEY, m)
}

export type AisleMemory = Record<string, string>
export async function getAisleMemory(): Promise<AisleMemory> {
  const m = await getSetting<AisleMemory>(MEMORY_KEY, {})
  return m && typeof m === 'object' && !Array.isArray(m) ? m : {}
}
// Retient (ou corrige) le rayon d'un produit pour les prochaines fois.
export async function rememberAisle(label: string, aisle: string): Promise<AisleMemory> {
  const m = await getAisleMemory()
  m[ingredientKey(label)] = aisle
  await setSetting(MEMORY_KEY, m)
  return m
}
export async function saveAisleMemory(m: AisleMemory) {
  await setSetting(MEMORY_KEY, m)
}

// Rayon d'un ingrédient : d'abord celui que vous avez choisi la dernière fois, sinon deviné par mots-clés
// (le mot le plus long l'emporte : « lait de coco » avant « lait »), et seulement parmi vos rayons.
export function guessAisle(label: string, memory: AisleMemory = {}, aisles: string[] = [...AISLES]): string {
  const remembered = memory[ingredientKey(label)]
  if (remembered && aisles.includes(remembered)) return remembered
  const g = keywordAisle(label)
  return aisles.includes(g) ? g : OTHER
}

function keywordAisle(label: string): string {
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
  return normalize(label.replace(/œ/gi, 'oe').replace(/æ/gi, 'ae'))
    .replace(/\(.*?\)/g, ' ')
    .replace(/^[\s\d.,/½¼¾-]+/, '')
    .replace(/^(g|kg|mg|ml|cl|dl|l|c\.?\s*a\.?\s*[cs]\.?|cuilleres?\s+a\s+(soupe|cafe)|cs|cc|pincees?|sachets?|boites?|tranches?|gousses?|brins?|bottes?|verres?|tasses?|pots?)\b\.?\s*/, '')
    .replace(/^(de |d'|du |des )/, '')
    .replace(/[^a-z0-9œ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const COLS = 'id, label, aisle, recipe_id, plan_day, checked, created_at, quantity, unit, note, photo_url'

export async function listShopping(): Promise<ShoppingItem[]> {
  const { data, error } = await supabase.from('shopping_items').select(COLS).order('created_at')
  if (error) throw error
  return data as ShoppingItem[]
}

export async function addShopping(
  items: { label: string; recipe_id?: string | null; plan_day?: string | null; quantity?: number | null; unit?: string | null; note?: string | null }[],
  memory: AisleMemory = {},
  aisles: string[] = [...AISLES],
): Promise<ShoppingItem[]> {
  if (!items.length) return []
  const rows = items.map((i) => ({ label: i.label.trim(), aisle: guessAisle(i.label, memory, aisles), recipe_id: i.recipe_id ?? null, plan_day: i.plan_day ?? null, quantity: i.quantity ?? null, unit: i.unit ?? null, note: i.note ?? null }))
  const { data, error } = await supabase.from('shopping_items').insert(rows).select(COLS)
  if (error) throw error
  return data as ShoppingItem[]
}

export async function updateShopping(id: string, patch: Partial<Pick<ShoppingItem, 'checked' | 'aisle' | 'label' | 'quantity' | 'unit' | 'note' | 'photo_url'>>) {
  const { error } = await supabase.from('shopping_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function renameAisleOnItems(from: string, to: string) {
  const { error } = await supabase.from('shopping_items').update({ aisle: to }).eq('aisle', from)
  if (error) throw error
}

export async function removeShopping(ids: string[], photos: string[] = []) {
  if (!ids.length) return
  // Les photos d'articles ne sont pas gardées : on les efface avec l'article.
  if (photos.length) {
    const paths = photos.map((u) => u.split('/storage/v1/object/public/photos/')[1]).filter(Boolean).map(decodeURIComponent)
    if (paths.length) await supabase.storage.from('photos').remove(paths)
  }
  const { error } = await supabase.from('shopping_items').delete().in('id', ids)
  if (error) throw error
}
