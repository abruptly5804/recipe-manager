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
  tags: string[]
  rating: number | null
  notes: string | null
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
  tags: ['à tester'],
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
