import { supabase } from './supabase'

export type Slot = 'matin' | 'midi' | 'gouter' | 'soir'
export const SLOTS: Slot[] = ['matin', 'midi', 'gouter', 'soir']
export const SLOT_LABELS: Record<Slot, string> = { matin: 'Petit-déjeuner', midi: 'Déjeuner', gouter: 'Goûter', soir: 'Dîner' }

// Réglages du planning, propres à chaque compte (stockés dans le profil Supabase de l'utilisateur).
export type PlanView = 'semaine' | 'mois'
export type PlanLayout = 'tableau' | 'cartes'

export interface PlanningSettings {
  view: PlanView
  layout: PlanLayout
  startDay: number // jour de début en vue semaine, comme Date.getDay() : 0 = dimanche, 1 = lundi…
  days: number // nombre de jours en vue semaine
  slots: Slot[] // repas affichés
  weekdayLeftovers: boolean // « Restes » par défaut les midis du lundi au vendredi
}

export const DEFAULT_SETTINGS: PlanningSettings = { view: 'semaine', layout: 'tableau', startDay: 1, days: 7, slots: ['midi', 'soir'], weekdayLeftovers: true }
export const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

function sanitize(v: Partial<PlanningSettings> | null | undefined): PlanningSettings {
  const d = DEFAULT_SETTINGS
  if (!v) return d
  return {
    view: v.view === 'mois' ? 'mois' : 'semaine',
    layout: v.layout === 'cartes' ? 'cartes' : 'tableau',
    startDay: Number.isInteger(v.startDay) && v.startDay! >= 0 && v.startDay! <= 6 ? v.startDay! : d.startDay,
    days: Number.isInteger(v.days) && v.days! >= 1 && v.days! <= 14 ? v.days! : d.days,
    slots: Array.isArray(v.slots) && v.slots.length ? SLOTS.filter((x) => v.slots!.includes(x)) : d.slots,
    weekdayLeftovers: v.weekdayLeftovers !== false,
  }
}

// Midi du lundi au vendredi : on y affiche « Restes » tant qu'aucun plat n'est prévu.
export function isLeftoverSlot(d: Date, slot: Slot): boolean {
  return slot === 'midi' && d.getDay() >= 1 && d.getDay() <= 5
}

export async function getPlanningSettings(): Promise<PlanningSettings> {
  const { data } = await supabase.auth.getUser()
  return sanitize(data.user?.user_metadata?.planning)
}

export async function savePlanningSettings(value: PlanningSettings) {
  const { error } = await supabase.auth.updateUser({ data: { planning: value } })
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
const rowFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' })
const cardFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })

export const formatDay = (d: Date) => dayFmt.format(d)
export const formatShort = (d: Date) => shortFmt.format(d)
export const formatRow = (d: Date) => rowFmt.format(d) // « mer. 16 »
export const formatCard = (d: Date) => cardFmt.format(d) // « mercredi 16 déc. »
export const formatMonth = (d: Date) => monthFmt.format(d) // « décembre 2026 »

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1)
}

export function daysInMonth(d: Date): Date[] {
  const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  return Array.from({ length: n }, (_, i) => new Date(d.getFullYear(), d.getMonth(), i + 1))
}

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

// « Restes » retirés à la main : liste de dates partagée par les deux comptes (table settings).
const RESTES_KEY = 'restes:retires'

export async function getRemovedLeftovers(): Promise<string[]> {
  const { data } = await supabase.from('settings').select('value').eq('key', RESTES_KEY).maybeSingle()
  return Array.isArray(data?.value) ? (data!.value as string[]) : []
}

export async function removeLeftover(day: string): Promise<string[]> {
  const list = [...new Set([...(await getRemovedLeftovers()), day])].sort()
  const { error } = await supabase.from('settings').upsert({ key: RESTES_KEY, value: list, updated_at: new Date().toISOString() })
  if (error) throw error
  return list
}
