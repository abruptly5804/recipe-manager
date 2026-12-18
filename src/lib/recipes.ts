import { supabase } from './supabase'
import type { Category, Recipe, RecipeDraft } from './types'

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

export async function savePhotoPosition(id: string, field: 'photo_pos_mobile' | 'photo_pos_desktop', value: string) {
  const { error } = await supabase.from('recipes').update({ [field]: value }).eq('id', id)
  if (error) throw error
}

export async function deleteRecipe(id: string) {
  const { error } = await supabase.from('recipes').delete().eq('id', id)
  if (error) throw error
}

// Réduit la photo (1600 px max, JPEG) avant envoi : ~300 Ko au lieu de 3-5 Mo.
async function shrink(file: File, maxSide = 1600): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}

export async function uploadPhoto(file: File, folder = ''): Promise<string> {
  const blob = await shrink(file)
  const path = `${folder}${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: blob.type || 'image/jpeg' })
  if (error) throw error
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
}

// Supprime une photo du stockage à partir de son adresse publique.
export async function deletePhoto(url: string) {
  const path = url.split('/storage/v1/object/public/photos/')[1]
  if (path) await supabase.storage.from('photos').remove([decodeURIComponent(path)])
}

export interface ImportResult extends Partial<RecipeDraft> {
  suggested_tags?: string[]
  error?: string
}

export async function importFromUrl(url: string): Promise<ImportResult> {
  const { data, error } = await supabase.functions.invoke(import.meta.env.VITE_IMPORT_FUNCTION || 'import-recipe', { body: { url } })
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(body?.error ?? "Import impossible depuis cette adresse.")
  }
  return data as ImportResult
}

const ORDER_KEY = 'categories:ordre'

// Catégories, avec l'ordre choisi par le foyer (liste d'identifiants partagée dans la table settings).
export async function listCategories(): Promise<Category[]> {
  const [{ data, error }, order] = await Promise.all([
    supabase.from('categories').select('id, name, parent_id'),
    supabase.from('settings').select('value').eq('key', ORDER_KEY).maybeSingle(),
  ])
  if (error) throw error
  const ids: string[] = Array.isArray(order.data?.value) ? order.data!.value : []
  return (data as Category[]).map((c) => (ids.includes(c.id) ? { ...c, position: ids.indexOf(c.id) } : c))
}

export async function saveCategoryOrder(ids: string[]) {
  const { error } = await supabase.from('settings').upsert({ key: ORDER_KEY, value: ids, updated_at: new Date().toISOString() })
  if (error) throw error
}

export async function addCategory(name: string, parent_id: string | null): Promise<Category> {
  const { data, error } = await supabase.from('categories').insert({ name: name.trim(), parent_id }).select('id, name, parent_id').single()
  if (error) throw new Error(error.code === '23505' ? 'Cette catégorie existe déjà.' : error.message)
  return data as Category
}

export async function renameCategory(id: string, name: string) {
  const { error } = await supabase.from('categories').update({ name: name.trim() }).eq('id', id)
  if (error) throw new Error(error.code === '23505' ? 'Ce nom est déjà pris à cet endroit.' : error.message)
}

export async function deleteCategory(id: string) {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw error
}

// Photo d'une page de livre -> recette (fonction Supabase qui appelle Claude).
export async function importFromPhoto(file: File): Promise<ImportResult> {
  const blob = await shrink(file, 2000)
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  const media_type = blob.type === 'image/png' || blob.type === 'image/webp' ? blob.type : 'image/jpeg'
  const { data, error } = await supabase.functions.invoke(import.meta.env.VITE_PHOTO_FUNCTION, {
    body: { image: btoa(binary), media_type },
  })
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(body?.error ?? 'Lecture de la photo impossible.')
  }
  return data as ImportResult
}

// « Ça va avec » : on enregistre l'association des deux côtés.
export async function setPair(a: Recipe, b: Recipe, on: boolean) {
  const upd = (r: Recipe, other: string) => {
    const cur = new Set(r.pairs ?? [])
    if (on) cur.add(other); else cur.delete(other)
    return [...cur]
  }
  const pa = upd(a, b.id), pb = upd(b, a.id)
  const [r1, r2] = await Promise.all([
    supabase.from('recipes').update({ pairs: pa }).eq('id', a.id),
    supabase.from('recipes').update({ pairs: pb }).eq('id', b.id),
  ])
  if (r1.error) throw r1.error
  if (r2.error) throw r2.error
  return { a: { ...a, pairs: pa }, b: { ...b, pairs: pb } }
}
