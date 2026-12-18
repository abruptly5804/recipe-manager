import type { PlanItem } from './planning'
import { isDough, normalize, type Category, type Recipe } from './types'

// Étape 4 : suggestions selon la saison, vos notes et ce que vous avez mangé récemment.

export function currentSeason(d = new Date()): string {
  const m = d.getMonth()
  return m <= 1 || m === 11 ? 'hiver' : m <= 4 ? 'printemps' : m <= 7 ? 'ete' : 'automne'
}

// Tirage pseudo-aléatoire stable pour une même graine (change avec le jour ou avec « Autres idées »).
export function seeded(seed: string): number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

export function inCategory(r: Recipe, cats: Category[], name: string): boolean {
  const byId = new Map(cats.map((c) => [c.id, c]))
  let c = r.category_id ? byId.get(r.category_id) : undefined
  for (let i = 0; c && i < 10; i++) {
    if (normalize(c.name) === name) return true
    c = c.parent_id ? byId.get(c.parent_id) : undefined
  }
  return false
}

// Un « repas » proposable : ni pâte, ni garniture, ni accompagnement, ni sauce, ni dessert, ni apéro.
export function isMeal(r: Recipe, cats: Category[]): boolean {
  if (isDough(r, cats)) return false
  if (['garnitures', 'accompagnements', 'accompagnement', 'sauces', 'desserts', 'dessert', 'apero'].some((n) => inCategory(r, cats, n))) return false
  return !r.tags.some((t) => ['dessert', 'sauce', 'accompagnement'].includes(normalize(t)))
}

export interface Suggestion {
  recipe: Recipe
  score: number
  reasons: string[]
}

const DAY = 86400000

// Note chaque recette ; `history` = repas planifiés (passés et à venir), `ref` = date de référence (AAAA-MM-JJ).
export function rankRecipes(
  recipes: Recipe[],
  cats: Category[],
  history: PlanItem[],
  ref: string,
  salt = '',
  only: (r: Recipe) => boolean = (r) => isMeal(r, cats),
): Suggestion[] {
  const season = currentSeason(new Date(ref))
  const refTime = new Date(ref).getTime()
  // Écart (en jours) avec le repas le plus proche de la date de référence, avant ou après.
  const gap = new Map<string, number>()
  const count = new Map<string, number>()
  for (const h of history) {
    if (!h.recipe_id) continue
    const d = Math.abs(new Date(h.day).getTime() - refTime) / DAY
    gap.set(h.recipe_id, Math.min(gap.get(h.recipe_id) ?? Infinity, d))
    count.set(h.recipe_id, (count.get(h.recipe_id) ?? 0) + 1)
  }
  return recipes
    .filter(only)
    .map((r) => {
      const tags = r.tags.map(normalize)
      const reasons: string[] = []
      let score = seeded(salt + ref + r.id) * 2.5
      if (tags.includes(season)) { score += 3; reasons.push('de saison') }
      const otherSeason = ['hiver', 'printemps', 'ete', 'automne'].some((s) => s !== season && tags.includes(s))
      if (otherSeason && !tags.includes(season)) score -= 2.5
      if (r.rating) { score += (r.rating - 3) * 0.9; if (r.rating >= 4) reasons.push('★'.repeat(r.rating)) }
      if (tags.includes('validee')) score += 0.8
      if (tags.includes('a tester')) { score += 0.5; reasons.push('à tester') }
      const g = gap.get(r.id)
      if (g === undefined) { score += 1; reasons.push('jamais planifié') }
      else if (g < 7) score -= 6
      else if (g < 14) score -= 3
      else if (g < 21) score -= 1
      else if (g > 42) { score += 1.5; reasons.push(`pas mangé depuis ${Math.round(g / 7)} sem.`) }
      if ((count.get(r.id) ?? 0) >= 3) score += 0.5 // un classique de la maison
      return { recipe: r, score, reasons }
    })
    .sort((a, b) => b.score - a.score)
}

// Propose un repas pour chaque case, sans doublon et en évitant deux fois la même catégorie d'affilée.
export function proposeMeals(
  cells: { day: string; slot: string }[],
  recipes: Recipe[],
  cats: Category[],
  history: PlanItem[],
  salt = '',
): { day: string; slot: string; suggestion: Suggestion }[] {
  const used = new Set<string>()
  const out: { day: string; slot: string; suggestion: Suggestion }[] = []
  let lastCat: string | null = null
  for (const cell of cells) {
    const ranked = rankRecipes(recipes, cats, history, cell.day, salt + cell.slot).filter((s) => !used.has(s.recipe.id))
    const pick = ranked.find((s) => !lastCat || s.recipe.category_id !== lastCat) ?? ranked[0]
    if (!pick) break
    used.add(pick.recipe.id)
    lastCat = pick.recipe.category_id
    out.push({ ...cell, suggestion: pick })
  }
  return out
}
