import { ingredientKey } from './shopping'
import { supabase } from './supabase'

export type Place = 'congelateur' | 'placard'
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
}

export const LEVEL_LABELS: Record<Level, string> = { ok: 'En stock', bas: 'Bientôt fini', vide: 'Épuisé' }

const COLS = 'id, place, label, recipe_id, portions, frozen_on, level, note, created_at'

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
export function findInPantry(ingredient: string, pantry: StockItem[]): StockItem | undefined {
  const ing = ` ${ingredientKey(ingredient)} `
  return pantry
    .filter((p) => p.place === 'placard')
    .map((p) => ({ p, k: ingredientKey(p.label) }))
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
