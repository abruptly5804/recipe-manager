import { supabase } from './supabase'

export type Slot = 'midi' | 'soir'
export const SLOTS: Slot[] = ['midi', 'soir']
export const SLOT_LABELS: Record<Slot, string> = { midi: 'Midi', soir: 'Soir' }

export interface PlanItem {
  id: string
  day: string // AAAA-MM-JJ
  slot: Slot
  recipe_id: string | null
  note: string | null
  servings: number | null
  position: number
}

// Dates locales au format AAAA-MM-JJ (sans passer par l'UTC, qui décale d'un jour).
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export function mondayOf(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  r.setDate(r.getDate() - ((r.getDay() + 6) % 7))
  return r
}

const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const shortFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })

export const formatDay = (d: Date) => dayFmt.format(d)
export const formatShort = (d: Date) => shortFmt.format(d)

export async function listPlan(from: string, to: string): Promise<PlanItem[]> {
  const { data, error } = await supabase
    .from('meal_plan')
    .select('id, day, slot, recipe_id, note, servings, position')
    .gte('day', from)
    .lte('day', to)
    .order('position')
    .order('created_at')
  if (error) throw error
  return data as PlanItem[]
}

export async function planForRecipe(recipeId: string): Promise<PlanItem[]> {
  const { data, error } = await supabase
    .from('meal_plan')
    .select('id, day, slot, recipe_id, note, servings, position')
    .eq('recipe_id', recipeId)
    .order('day', { ascending: false })
    .limit(20)
  if (error) throw error
  return data as PlanItem[]
}

export async function addPlanItem(item: { day: string; slot: Slot; recipe_id?: string | null; note?: string | null }): Promise<PlanItem> {
  const { data, error } = await supabase
    .from('meal_plan')
    .insert({ recipe_id: null, note: null, ...item, position: Date.now() % 2147483647 })
    .select('id, day, slot, recipe_id, note, servings, position')
    .single()
  if (error) throw error
  return data as PlanItem
}

export async function movePlanItem(id: string, day: string, slot: Slot) {
  const { error } = await supabase.from('meal_plan').update({ day, slot }).eq('id', id)
  if (error) throw error
}

export async function removePlanItem(id: string) {
  const { error } = await supabase.from('meal_plan').delete().eq('id', id)
  if (error) throw error
}
