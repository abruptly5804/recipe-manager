// Edge Function Supabase : lit la photo d'une page de livre et renvoie la recette structurée.
// Secret requis : ANTHROPIC_API_KEY (Supabase > Edge Functions > Secrets).
// Optionnel : PHOTO_MODEL (par défaut claude-haiku-5-5 ; claude-opus-5-5 pour plus de précision).
import Anthropic from 'npm:@anthropic-ai/sdk'
import { z } from 'npm:zod'
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk/helpers/zod'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const RecipeSchema = z.object({
  found: z.boolean().describe('false si la photo ne contient pas de recette lisible'),
  title: z.string(),
  description: z.string(),
  servings: z.string().describe('ex. "4 personnes", vide si absent'),
  prep_minutes: z.number().int().nullable(),
  cook_minutes: z.number().int().nullable(),
  ingredients: z.array(z.string()).describe('un ingrédient par élément, avec quantité et unité'),
  steps: z.array(z.string()).describe('une étape par élément, dans l\'ordre'),
  suggested_tags: z.array(z.string()).describe('2 à 5 tags courts en minuscules : type de plat, saison si évidente'),
})

const PROMPT = `Voici la photo d'une page de livre de cuisine (éventuellement deux pages, ou une recette sur plusieurs colonnes).
Recopie fidèlement la recette en français, sans rien inventer ni reformuler les quantités.
- Garde les sous-titres de parties (« Pour la pâte », « Pour la garniture ») en les insérant comme ingrédient ou étape commençant par « — ».
- Ignore les numéros de page, publicités, légendes de photos et autres recettes coupées.
- Si plusieurs recettes complètes sont visibles, prends la principale.
- Si aucune recette n'est lisible, mets found à false et laisse les autres champs vides.`

const MEDIA = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { image, media_type } = await req.json()
    if (typeof image !== 'string' || !MEDIA.includes(media_type)) throw new Error('Image manquante ou format non pris en charge.')
    if (image.length > 7_000_000) throw new Error('Image trop lourde.')

    const client = new Anthropic() // lit ANTHROPIC_API_KEY
    const response = await client.messages.parse({
      model: Deno.env.get('PHOTO_MODEL') ?? 'claude-haiku-5-5',
      max_tokens: 8000,
      output_config: { effort: 'low', format: zodOutputFormat(RecipeSchema) },
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type, data: image } },
          { type: 'text', text: PROMPT },
        ],
      }],
    })

    if (response.stop_reason === 'refusal') throw new Error('La lecture de cette photo a été refusée.')
    const r = response.parsed_output
    if (!r) throw new Error('Lecture impossible, réessayez avec une photo plus nette.')
    if (!r.found) {
      return Response.json({ error: 'Aucune recette lisible sur cette photo.' }, { status: 422, headers: cors })
    }
    const { found: _f, ...recipe } = r
    return Response.json({ ...recipe, source_type: 'livre' }, { headers: cors })
  } catch (e) {
    const status = e instanceof Anthropic.APIError ? 502 : 400
    return Response.json({ error: String((e as Error).message ?? e) }, { status, headers: cors })
  }
})
