import { supabase } from './supabase'

export type Slot = 'matin' | 'midi' | 'gouter' | 'soir'
export const SLOTS: Slot[] = ['matin', 'midi', 'gouter', 'soir']
export const SLOT_LABELS: Record<Slot, string> = { matin: 'Matin', midi: 'Midi', gouter: 'Goûter', soir: 'Soir' }

// Réglages partagés du planning (table settings, clé « planning »).
export interface PlanningSettings {
  startDay: number // jour de début, comme Date.getDay() : 0 = dimanche, 1 = lundi…
  days: number // nombre de jours affichés
  slots: Slot[] // repas affichés
}

export const DEFAULT_SETTINGS: PlanningSettings = { startDay: 1, days: 7, slots: ['midi', 'soir'] }
export const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

export async function getPlanningSettings(): Promise<PlanningSettings> {
  const { data, error } = await supabase.from('settings').select('value').eq('key', 'planning').maybeSingle()
  if (error || !data) return DEFAULT_SETTINGS
  const v = data.value as Partial<PlanningSettings>
  return {
    startDay: Number.isInteger(v.startDay) && v.startDay! >= 0 && v.startDay! <= 6 ? v.startDay! : DEFAULT_SETTINGS.startDay,
    days: Number.isInteger(v.days) && v.days! >= 1 && v.days! <= 14 ? v.days! : DEFAULT_SETTINGS.days,
    slots: Array.isArray(v.slots) && v.slots.length ? SLOTS.filter((x) => v.slots!.includes(x)) : DEFAULT_SETTINGS.slots,
  }
}

export async function savePlanningSettings(value: PlanningSettings) {
  const { error } = await supabase.from('settings').upsert({ key: 'planning', value, updated_at: new Date().toISOString() })
  if (error) throw error
}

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

// Début de la période contenant d (dernier jour « startDay » passé, ou d lui-même).
export function periodStart(d: Date, startDay = 1): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  r.setDate(r.getDate() - ((r.getDay() - startDay + 7) % 7))
  return r
}

export const mondayOf = (d: Date) => periodStart(d, 1)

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
