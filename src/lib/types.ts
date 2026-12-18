export type SourceType = 'livre' | 'site' | 'familywall' | 'perso' | 'autre'

export interface Recipe {
  id: string
  title: string
  description: string | null
  ingredients: string[]
  steps: string[]
  servings: string | null
  prep_minutes: number | null
  cook_minutes: number | null
  source_type: SourceType
  source: string | null
  source_url: string | null
  photo_url: string | null
  photo_pos_mobile: string | null
  photo_pos_desktop: string | null
  tags: string[]
  category_id: string | null
  rating: number | null
  notes: string | null
  pairs?: string[] // recettes associées à la main (« Ça va avec »)
  created_at: string
  updated_at: string
}

export type RecipeDraft = Omit<Recipe, 'id' | 'created_at' | 'updated_at'>

export const emptyDraft: RecipeDraft = {
  title: '',
  description: '',
  ingredients: [],
  steps: [],
  servings: '',
  prep_minutes: null,
  cook_minutes: null,
  source_type: 'autre',
  source: '',
  source_url: '',
  photo_url: '',
  photo_pos_mobile: null,
  photo_pos_desktop: null,
  tags: ['à tester'],
  category_id: null,
  rating: null,
  notes: '',
}

export const SOURCE_LABELS: Record<SourceType, string> = {
  livre: 'Livre',
  site: 'Site web',
  familywall: 'FamilyWall',
  perso: 'Recette perso',
  autre: 'Autre',
}

// Tags proposés d'office, en plus de ceux déjà utilisés.
export const DEFAULT_TAGS = [
  'à tester', 'validée', 'dessert', 'plat', 'entrée', 'apéro', 'pâte', 'tarte', 'quiche',
  'pain', 'végétarien', 'rapide', 'printemps', 'été', 'automne', 'hiver',
]

export function formatMinutes(m: number | null): string {
  if (!m) return ''
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? `${h} h${r ? ` ${String(r).padStart(2, '0')}` : ''}` : `${r} min`
}

export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export interface Category {
  id: string
  name: string
  parent_id: string | null
  position?: number // ordre choisi sur la page Catégories (sinon ordre alphabétique)
}

export interface CategoryNode extends Category {
  children: Category[]
}

export function categoryTree(cats: Category[]): CategoryNode[] {
  const byName = (a: Category, b: Category) =>
    (a.position ?? 1e9) - (b.position ?? 1e9) || a.name.localeCompare(b.name, 'fr')
  return cats
    .filter((c) => !c.parent_id)
    .sort(byName)
    .map((p) => ({ ...p, children: cats.filter((c) => c.parent_id === p.id).sort(byName) }))
}

export function categoryLabel(cats: Category[], id: string | null): string {
  const c = cats.find((x) => x.id === id)
  if (!c) return ''
  const parent = cats.find((x) => x.id === c.parent_id)
  return parent ? `${parent.name} › ${c.name}` : c.name
}

// Une pâte (catégorie « Pâtes » ou une de ses sous-catégories, ou tag « pâte ») n'est pas proposée au planning.
export function isDough(r: Recipe, cats: Category[]): boolean {
  if (r.tags.some((t) => normalize(t) === 'pate')) return true
  const byId = new Map(cats.map((c) => [c.id, c]))
  let c = r.category_id ? byId.get(r.category_id) : undefined
  for (let i = 0; c && i < 10; i++) {
    if (normalize(c.name) === 'pates') return true
    c = c.parent_id ? byId.get(c.parent_id) : undefined
  }
  return false
}
