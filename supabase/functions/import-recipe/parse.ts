// Extraction d'une recette depuis le HTML d'une page (balisage schema.org/Recipe).
type Json = any

export function findRecipe(node: Json): Json | null {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = findRecipe(n)
      if (r) return r
    }
    return null
  }
  const type = node['@type']
  if (type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))) return node
  if (node['@graph']) return findRecipe(node['@graph'])
  return null
}

function text(v: Json): string {
  if (v == null) return ''
  if (typeof v === 'string') return decode(v.replace(/<[^>]+>/g, '')).trim()
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join(', ')
  if (typeof v === 'object') return text(v.text ?? v.name ?? '')
  return String(v)
}

function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

function steps(v: Json): string[] {
  if (!v) return []
  if (typeof v === 'string') return v.split(/\n+/).map((s) => text(s)).filter(Boolean)
  if (Array.isArray(v)) {
    return v.flatMap((s) => {
      if (s && typeof s === 'object' && s['@type'] === 'HowToSection') return steps(s.itemListElement)
      return [text(s)]
    }).filter(Boolean)
  }
  return [text(v)]
}

function minutes(iso: Json): number | null {
  if (typeof iso !== 'string') return null
  const m = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/)
  if (!m) return null
  const total = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  return total || null
}

function image(v: Json): string | null {
  if (!v) return null
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return image(v[0])
  return v.url ?? null
}


export function extractRecipe(html: string, url: string) {
  let recipe: Json = null
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      recipe = findRecipe(JSON.parse(m[1].trim()))
    } catch { /* bloc JSON-LD mal formé : on passe au suivant */ }
    if (recipe) break
  }
  if (!recipe) return null
  const keywords = typeof recipe.keywords === 'string' ? recipe.keywords.split(',') : recipe.keywords ?? []
  const site = new URL(url).hostname.replace(/^www\./, '')
  return {
    title: text(recipe.name),
    description: text(recipe.description),
    ingredients: (recipe.recipeIngredient ?? recipe.ingredients ?? []).map(text).filter(Boolean),
    steps: steps(recipe.recipeInstructions),
    servings: text(Array.isArray(recipe.recipeYield) ? recipe.recipeYield[recipe.recipeYield.length - 1] : recipe.recipeYield),
    prep_minutes: minutes(recipe.prepTime),
    cook_minutes: minutes(recipe.cookTime),
    photo_url: image(recipe.image),
    source_type: 'site',
    source: site,
    source_url: url,
    suggested_tags: [...new Set([...keywords, ...[].concat(recipe.recipeCategory ?? [])].map((k: Json) => text(k).toLowerCase()).filter(Boolean))].slice(0, 6),
  }
}
