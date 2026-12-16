import { supabase } from './supabase'
import type { Recipe, RecipeDraft } from './types'

export async function listRecipes(): Promise<Recipe[]> {
  const { data, error } = await supabase.from('recipes').select('*').order('title')
  if (error) throw error
  return data as Recipe[]
}

export async function getRecipe(id: string): Promise<Recipe> {
  const { data, error } = await supabase.from('recipes').select('*').eq('id', id).single()
  if (error) throw error
  return data as Recipe
}

function clean(d: RecipeDraft) {
  return {
    ...d,
    ingredients: d.ingredients.map((s) => s.trim()).filter(Boolean),
    steps: d.steps.map((s) => s.trim()).filter(Boolean),
    tags: [...new Set(d.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))],
    source_url: d.source_url || null,
    photo_url: d.photo_url || null,
  }
}

export async function saveRecipe(draft: RecipeDraft, id?: string): Promise<Recipe> {
  const q = id
    ? supabase.from('recipes').update(clean(draft)).eq('id', id)
    : supabase.from('recipes').insert(clean(draft))
  const { data, error } = await q.select().single()
  if (error) throw error
  return data as Recipe
}

export async function deleteRecipe(id: string) {
  const { error } = await supabase.from('recipes').delete().eq('id', id)
  if (error) throw error
}

export async function uploadPhoto(file: File): Promise<string> {
  const ext = file.name.split('.').pop() ?? 'jpg'
  const path = `${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('photos').upload(path, file, { contentType: file.type })
  if (error) throw error
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
}

export interface ImportResult extends Partial<RecipeDraft> {
  suggested_tags?: string[]
  error?: string
}

export async function importFromUrl(url: string): Promise<ImportResult> {
  const { data, error } = await supabase.functions.invoke('import-recipe', { body: { url } })
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(body?.error ?? "Import impossible depuis cette adresse.")
  }
  return data as ImportResult
}
