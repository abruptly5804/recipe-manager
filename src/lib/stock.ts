import { ingredientKey } from './shopping'
import { supabase } from './supabase'

export type Place = 'congelateur' | 'placard' | 'apero'
export type Level = 'ok' | 'bas' | 'vide'

export interface StockItem {
  id: string
  place: Place
  label: string
  recipe_id: string | null
  portions: number | null
  frozen_on: string | null
  level: Level
  note: string | null
  created_at: string
  quantity: number | null // placards : quantité en stock
  unit: string | null // '' = pièces, g, kg, ml, cl, L
  pack_size: number | null // vendu par (dans la même unité)
  category: string | null // placards et apéro : rayon de rangement (vide = deviné d'après le nom)
}

export const STOCK_UNITS = ['', 'g', 'kg', 'ml', 'cl', 'L'] as const

export const LEVEL_LABELS: Record<Level, string> = { ok: 'En stock', bas: 'Bientôt fini', vide: 'Épuisé' }

const COLS = 'id, place, label, recipe_id, portions, frozen_on, level, note, created_at, quantity, unit, pack_size, category'

export async function listStock(): Promise<StockItem[]> {
  const { data, error } = await supabase.from('stock_items').select(COLS).order('label')
  if (error) throw error
  return data as StockItem[]
}

export async function addStock(item: Partial<StockItem> & { place: Place; label: string }): Promise<StockItem> {
  const { data, error } = await supabase.from('stock_items').insert({ ...item, label: item.label.trim() }).select(COLS).single()
  if (error) throw error
  return data as StockItem
}

export async function updateStock(id: string, patch: Partial<StockItem>) {
  const { error } = await supabase.from('stock_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function removeStock(id: string) {
  const { error } = await supabase.from('stock_items').delete().eq('id', id)
  if (error) throw error
}

// Un ingrédient de recette correspond-il à un produit des placards ? (« 2 c. à s. d'huile d'olive » ↔ « Huile d'olive »)
// Singulier et pluriel confondus : « œuf » ↔ « oeufs ».
const singular = (k: string) => k.split(' ').map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w)).join(' ')

export function findInPantry(ingredient: string, pantry: StockItem[]): StockItem | undefined {
  const ing = ` ${singular(ingredientKey(ingredient))} `
  return pantry
    .filter((p) => p.place !== 'congelateur')
    .map((p) => ({ p, k: singular(ingredientKey(p.label)) }))
    .filter(({ k }) => k && ing.includes(` ${k} `))
    .sort((a, b) => b.k.length - a.k.length)[0]?.p
}

// Âge d'un plat congelé, en mois entiers.
export function monthsSince(iso: string | null): number {
  if (!iso) return 0
  const d = new Date(iso)
  const now = new Date()
  return (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0)
}

// Catégories proposées par espace, dans l'ordre d'affichage. On peut en créer d'autres librement.
export const CATEGORIES: Record<'placard' | 'apero', { name: string; words: string[] }[]> = {
  placard: [
    { name: '🧂 Épices et aromates', words: ['sel', 'poivre', 'epice', 'cumin', 'curry', 'paprika', 'cannelle', 'muscade', 'curcuma', 'gingembre', 'piment', 'herbe', 'thym', 'laurier', 'origan', 'basilic', 'romarin', 'persil', 'ciboulette', 'coriandre', 'vanille', 'safran', 'cardamome', 'clou de girofle', 'badiane', 'anis', 'ras el hanout', 'garam', 'quatre epices', 'colombo', 'tandoori', 'za atar', 'sumac', 'fenugrec', 'cayenne', 'espelette', 'baie', 'fleur de sel', 'mélange', 'melange'] },
    { name: '🌾 Farines et sucres', words: ['farine', 'maizena', 'fecule', 'sucre', 'cassonade', 'vergeoise', 'miel', 'sirop d erable', 'levure', 'bicarbonate', 'poudre d amande', 'chocolat', 'cacao', 'pepite', 'gelatine', 'agar', 'semoule fine', 'chapelure', 'polenta', 'sucre glace'] },
    { name: '🫒 Huiles et vinaigres', words: ['huile', 'vinaigre', 'olive', 'balsamique'] },
    { name: '🍝 Pâtes, riz et céréales', words: ['pate', 'linguine', 'gnocchi', 'vermicelle', 'tortilla', 'spaghetti', 'tagliatelle', 'penne', 'fusilli', 'coquillette', 'lasagne', 'nouille', 'riz', 'semoule', 'quinoa', 'boulgour', 'lentille', 'pois chiche', 'haricot', 'flocon', 'avoine', 'cereale', 'muesli', 'ble', 'orge', 'couscous'] },
    { name: '🥫 Conserves et bocaux', words: ['conserve', 'tomate', 'concentre', 'coulis', 'pulpe', 'thon', 'sardine', 'mais', 'olive', 'cornichon', 'capre', 'bocal', 'pesto', 'lait de coco', 'creme de coco', 'bouillon', 'cube'] },
    { name: '🥣 Sauces et condiments', words: ['moutarde', 'ketchup', 'mayonnaise', 'sauce', 'soja', 'nuoc', 'tabasco', 'worcestershire', 'harissa', 'sriracha', 'pate de curry', 'miso', 'tahin', 'confiture', 'pate a tartiner'] },
    { name: '☕ Thé, café, petit-déj', words: ['cafe', 'the', 'tisane', 'infusion', 'chicoree', 'biscotte', 'confiture', 'pain de mie'] },
    { name: '🥚 Œufs, lait, beurre', words: ['oeuf', 'lait', 'beurre', 'creme fraiche', 'creme liquide', 'fromage', 'parmesan', 'yaourt'] },
    { name: '🥜 Fruits secs et graines', words: ['amande', 'noisette', 'noix', 'pistache', 'cajou', 'raisin sec', 'abricot sec', 'pruneau', 'datte', 'figue sechee', 'graine', 'sesame', 'lin', 'chia', 'tournesol', 'courge', 'pignon', 'cranberr'] },
  ],
  apero: [
    { name: '🍹 Sirops', words: ['sirop', 'grenadine', 'menthe', 'orgeat', 'cordial'] },
    { name: '🥤 Sodas et jus', words: ['soda', 'cola', 'coca', 'limonade', 'tonic', 'schweppes', 'orangina', 'ice tea', 'jus', 'nectar', 'eau gazeuse', 'perrier', 'badoit', 'san pellegrino', 'ginger', 'diabolo', 'kombucha'] },
    { name: '🍺 Bières et cidres', words: ['biere', 'ipa', 'blonde', 'brune', 'ambree', 'blanche', 'lager', 'stout', 'pils', 'cidre', 'poire'] },
    { name: '🥃 Alcools forts', words: ['whisky', 'whiskey', 'bourbon', 'rhum', 'rum', 'vodka', 'gin', 'tequila', 'mezcal', 'cognac', 'armagnac', 'calvados', 'eau de vie', 'liqueur', 'get 27', 'cointreau', 'grand marnier', 'triple sec', 'amaretto', 'baileys', 'limoncello', 'chartreuse', 'absinthe', 'pastis', 'ricard', 'pernod'] },
    { name: '🍸 Apéritifs', words: ['martini', 'vermouth', 'campari', 'aperol', 'spritz', 'suze', 'lillet', 'porto', 'muscat', 'pineau', 'kir', 'creme de cassis', 'cassis', 'picon', 'byrrh', 'americano', 'noilly'] },
    { name: '🥨 Grignotage', words: ['chips', 'cacahuete', 'pistache', 'cajou', 'amande', 'olive', 'biscuit apero', 'crackers', 'tuc', 'bretzel', 'gressin', 'tapenade', 'houmous', 'saucisson', 'pop corn', 'popcorn', 'apericube'] },
  ],
}
export const OTHER_CATEGORY = 'Autres'

// Catégorie d'un produit : celle choisie, sinon devinée d'après les mots du nom.
export function categoryOf(item: Pick<StockItem, 'label' | 'category' | 'place'>): string {
  if (item.category) return item.category
  if (item.place === 'congelateur') return OTHER_CATEGORY
  // Le mot trouvé le plus tôt dans le nom l'emporte (« Sucre vanillé » → sucres, pas épices), puis le plus long.
  const k = ` ${singular(ingredientKey(item.label))} `
  let best: { name: string; pos: number; len: number } | null = null
  for (const c of CATEGORIES[item.place]) {
    for (const w of c.words) {
      const wk = singular(ingredientKey(w))
      if (!wk) continue
      const pos = k.indexOf(` ${wk}`)
      if (pos >= 0 && (!best || pos < best.pos || (pos === best.pos && w.length > best.len))) best = { name: c.name, pos, len: w.length }
    }
  }
  if (best) return best.name
  return OTHER_CATEGORY
}
