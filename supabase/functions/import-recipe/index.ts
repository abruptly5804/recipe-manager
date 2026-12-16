// Edge Function Supabase : lit une page de recette et renvoie ses données.
import { extractRecipe } from './parse.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { url } = await req.json()
    if (!/^https?:\/\//.test(url)) throw new Error('URL invalide')
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RecettesImport/1.0)', 'Accept-Language': 'fr-FR,fr' },
    })
    const recipe = extractRecipe(await res.text(), url)
    if (!recipe) {
      return Response.json({ error: 'Aucune recette lisible automatiquement sur cette page.' }, { status: 422, headers: cors })
    }
    return Response.json(recipe, { headers: cors })
  } catch (e) {
    return Response.json({ error: String((e as Error).message ?? e) }, { status: 400, headers: cors })
  }
})
