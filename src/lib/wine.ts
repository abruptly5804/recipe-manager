import { supabase } from './supabase'
import { normalize, type Category, type Recipe } from './types'

export type WineColor = 'rouge' | 'blanc' | 'rose' | 'effervescent' | 'liquoreux'

export interface Wine {
  id: string
  name: string
  producer: string | null
  color: WineColor
  region: string | null
  appellation: string | null
  grapes: string[]
  vintage: number | null
  quantity: number
  drink_from: number | null
  drink_until: number | null
  pairings: string[]
  location: string | null
  price: number | null
  rating: number | null
  notes: string | null
  photo_url: string | null
  created_at: string
}

export type WineDraft = Omit<Wine, 'id' | 'created_at'>

export const emptyWine: WineDraft = {
  name: '', producer: '', color: 'rouge', region: '', appellation: '', grapes: [], vintage: null, quantity: 1,
  drink_from: null, drink_until: null, pairings: [], location: '', price: null, rating: null, notes: '', photo_url: null,
}

export const COLORS: Record<WineColor, { label: string; emoji: string }> = {
  rouge: { label: 'Rouge', emoji: '🍷' },
  blanc: { label: 'Blanc', emoji: '🥂' },
  rose: { label: 'Rosé', emoji: '🌸' },
  effervescent: { label: 'Effervescent', emoji: '🍾' },
  liquoreux: { label: 'Liquoreux', emoji: '🍯' },
}

export const COMMON_GRAPES = [
  'Merlot', 'Cabernet sauvignon', 'Cabernet franc', 'Pinot noir', 'Syrah', 'Grenache', 'Gamay', 'Malbec', 'Mourvèdre',
  'Carignan', 'Cinsault', 'Tannat', 'Chardonnay', 'Sauvignon blanc', 'Chenin', 'Riesling', 'Gewurztraminer',
  'Viognier', 'Sémillon', 'Muscadet (melon de Bourgogne)', 'Pinot gris', 'Marsanne', 'Roussanne', 'Vermentino', 'Aligoté',
]

// Accords proposés ; chacun a des mots-clés pour le retrouver dans une recette.
export const PAIRINGS: { label: string; keywords: string[] }[] = [
  { label: 'Viande rouge', keywords: ['boeuf', 'bœuf', 'steak', 'entrecote', 'cote de boeuf', 'agneau', 'hache', 'burger', 'bourguignon', 'daube'] },
  { label: 'Viande blanche', keywords: ['porc', 'veau', 'roti', 'filet mignon', 'escalope'] },
  { label: 'Volaille', keywords: ['poulet', 'dinde', 'canard', 'pintade', 'volaille', 'chapon'] },
  { label: 'Gibier', keywords: ['gibier', 'chevreuil', 'sanglier', 'biche', 'faisan', 'lievre'] },
  { label: 'Poisson', keywords: ['poisson', 'saumon', 'cabillaud', 'thon', 'truite', 'bar', 'dorade', 'sole', 'colin'] },
  { label: 'Fruits de mer', keywords: ['crevette', 'moule', 'huitre', 'saint-jacques', 'homard', 'crabe', 'langoustine', 'fruits de mer'] },
  { label: 'Fromage', keywords: ['fromage', 'raclette', 'fondue', 'tartiflette', 'reblochon', 'comte', 'chevre', 'roquefort'] },
  { label: 'Charcuterie', keywords: ['charcuterie', 'jambon', 'saucisson', 'lardon', 'chorizo', 'rillettes', 'terrine'] },
  { label: 'Pâtes et pizza', keywords: ['pates', 'pizza', 'lasagne', 'spaghetti', 'carbonara', 'bolognaise', 'risotto', 'penne', 'tagliatelle'] },
  { label: 'Plats épicés', keywords: ['epice', 'curry', 'chili', 'piment', 'tajine', 'couscous', 'thai', 'indien', 'mexicain'] },
  { label: 'Barbecue', keywords: ['barbecue', 'bbq', 'grillade', 'brochette', 'plancha'] },
  { label: 'Végétarien', keywords: ['vegetarien', 'legumes', 'quiche', 'gratin', 'tarte salee', 'salade'] },
  { label: 'Apéritif', keywords: ['apero', 'aperitif', 'toast', 'tapas', 'amuse'] },
  { label: 'Dessert', keywords: ['dessert', 'gateau', 'tarte aux', 'chocolat', 'creme brulee', 'fruit'] },
]

// Où en est le vin dans sa garde.
export type Readiness = 'jeune' | 'apoint' | 'vite' | 'passe' | 'inconnu'
export const READINESS: Record<Readiness, string> = {
  jeune: 'Trop jeune', apoint: 'À point', vite: 'À boire vite', passe: 'Garde dépassée', inconnu: 'Garde non renseignée',
}
export function readiness(w: Pick<Wine, 'drink_from' | 'drink_until'>, year = new Date().getFullYear()): Readiness {
  if (!w.drink_from && !w.drink_until) return 'inconnu'
  if (w.drink_from && year < w.drink_from) return 'jeune'
  if (w.drink_until && year > w.drink_until) return 'passe'
  if (w.drink_until && year >= w.drink_until - 1) return 'vite'
  return 'apoint'
}

const COLS = '*'

export async function listWines(): Promise<Wine[]> {
  const { data, error } = await supabase.from('wines').select(COLS).order('name')
  if (error) throw error
  return data as Wine[]
}

function clean(d: WineDraft) {
  const t = (s: string | null) => (s && s.trim()) || null
  return {
    ...d, name: d.name.trim(), producer: t(d.producer), region: t(d.region), appellation: t(d.appellation),
    location: t(d.location), notes: t(d.notes),
    grapes: [...new Set(d.grapes.map((g) => g.trim()).filter(Boolean))],
    pairings: [...new Set(d.pairings)],
  }
}

export async function saveWine(d: WineDraft, id?: string): Promise<Wine> {
  const q = id ? supabase.from('wines').update(clean(d)).eq('id', id) : supabase.from('wines').insert(clean(d))
  const { data, error } = await q.select(COLS).single()
  if (error) throw error
  return data as Wine
}

export async function setWineQuantity(id: string, quantity: number) {
  const { error } = await supabase.from('wines').update({ quantity }).eq('id', id)
  if (error) throw error
}

export async function deleteWine(id: string) {
  const { error } = await supabase.from('wines').delete().eq('id', id)
  if (error) throw error
}

// Accords devinés pour une recette, d'après son titre, ses tags, ses ingrédients et sa catégorie.
export function recipePairings(r: Recipe, cats: Category[]): string[] {
  const cat = cats.find((c) => c.id === r.category_id)
  const parent = cat?.parent_id ? cats.find((c) => c.id === cat.parent_id) : undefined
  const text = ` ${normalize([r.title, ...r.tags, ...r.ingredients, cat?.name ?? '', parent?.name ?? ''].join(' '))} `
  return PAIRINGS.filter((p) => p.keywords.some((k) => text.includes(normalize(k)))).map((p) => p.label)
}

// Vins de la cave pour une recette : accords communs, puis ceux à boire en priorité.
export function winesFor(r: Recipe, cats: Category[], wines: Wine[]): { wine: Wine; match: string[] }[] {
  const wanted = recipePairings(r, cats)
  if (!wanted.length) return []
  const order: Readiness[] = ['vite', 'apoint', 'inconnu', 'passe', 'jeune']
  return wines
    .filter((w) => w.quantity > 0)
    .map((w) => ({ wine: w, match: w.pairings.filter((p) => wanted.includes(p)) }))
    .filter((x) => x.match.length)
    .sort((a, b) => b.match.length - a.match.length || order.indexOf(readiness(a.wine)) - order.indexOf(readiness(b.wine)))
    .slice(0, 3)
}
