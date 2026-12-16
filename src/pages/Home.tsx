import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  addDays, DEFAULT_SETTINGS, getPlanningSettings, getRemovedLeftovers, isLeftoverSlot, listPlan, periodStart,
  SLOT_LABELS, toISODate, WEEKDAYS, type PlanItem, type PlanningSettings,
} from '../lib/planning'
import { listCategories, listRecipes } from '../lib/recipes'
import { categoryLabel, isDough, normalize, type Category, type Recipe } from '../lib/types'

// Saison actuelle, pour mettre en avant les recettes taguées « hiver », « été »…
function currentSeason(d = new Date()): string {
  const m = d.getMonth()
  return m <= 1 || m === 11 ? 'hiver' : m <= 4 ? 'printemps' : m <= 7 ? 'ete' : 'automne'
}

// Petit tirage pseudo-aléatoire qui change chaque jour mais reste stable dans la journée.
function dailyRandom(seed: string): number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

function inCategory(r: Recipe, cats: Category[], name: string): boolean {
  const byId = new Map(cats.map((c) => [c.id, c]))
  let c = r.category_id ? byId.get(r.category_id) : undefined
  for (let i = 0; c && i < 10; i++) {
    if (normalize(c.name) === name) return true
    c = c.parent_id ? byId.get(c.parent_id) : undefined
  }
  return false
}

export default function Home() {
  const navigate = useNavigate()
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)
  const [cats, setCats] = useState<Category[]>([])
  const [cfg, setCfg] = useState<PlanningSettings>(DEFAULT_SETTINGS)
  const [items, setItems] = useState<PlanItem[]>([])
  const [recent, setRecent] = useState<PlanItem[]>([])
  const [removedLeftovers, setRemovedLeftovers] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')

  const now = new Date()
  const today = toISODate(now)
  const start = periodStart(now, cfg.startDay)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))

  useEffect(() => {
    listRecipes().then(setRecipes).catch((e) => setError(e.message))
    listCategories().then(setCats).catch(() => {})
    getRemovedLeftovers().then(setRemovedLeftovers).catch(() => {})
    getPlanningSettings().then(setCfg).catch(() => {})
    // Les 3 dernières semaines : pour ne pas remettre en avant un plat mangé récemment.
    listPlan(toISODate(addDays(now, -21)), toISODate(addDays(now, -1))).then(setRecent).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const from = toISODate(days[0])
  const to = toISODate(days[6])
  useEffect(() => {
    listPlan(from, to).then(setItems).catch((e) => setError(e.message))
  }, [from, to])

  const byId = useMemo(() => new Map((recipes ?? []).map((r) => [r.id, r])), [recipes])

  // « À l'honneur » : plats et desserts (ni pâtes ni garnitures), de saison, bien notés, pas mangés récemment.
  const featured = useMemo(() => {
    if (!recipes) return []
    const season = currentSeason()
    const eatenRecently = new Set(recent.map((x) => x.recipe_id).filter(Boolean))
    const plannedThisWeek = new Set(items.map((x) => x.recipe_id).filter(Boolean))
    return recipes
      .filter((r) => !isDough(r, cats) && !inCategory(r, cats, 'garnitures') && !plannedThisWeek.has(r.id))
      .map((r) => {
        const tags = r.tags.map(normalize)
        let score = dailyRandom(today + r.id) * 2
        if (tags.includes(season)) score += 3
        if (r.rating) score += r.rating * 0.6
        if (tags.includes('validee')) score += 1
        if (r.photo_url) score += 1
        if (eatenRecently.has(r.id)) score -= 4
        return { r, score }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((x) => x.r)
  }, [recipes, cats, recent, items, today])

  const latest = useMemo(
    () => [...(recipes ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4),
    [recipes],
  )

  const slots = cfg.slots
  const hour = now.getHours()
  const hello = hour < 5 || hour >= 18 ? 'Bonsoir' : 'Bonjour'

  function search(e: React.FormEvent) {
    e.preventDefault()
    navigate(query.trim() ? `/recettes?q=${encodeURIComponent(query.trim())}` : '/recettes')
  }

  return (
    <main className="page home">
      <section className="home-hero">
        <div>
          <h1>{hello} 👋</h1>
          <p className="muted">
            {now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            {recipes ? ` · ${recipes.length} recette${recipes.length > 1 ? 's' : ''}` : ''}
          </p>
        </div>
        <form onSubmit={search} className="home-search">
          <input type="search" placeholder="Une recette, un ingrédient…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </form>
      </section>

      {error && <p className="error">{error}</p>}

      <section>
        <div className="section-head">
          <h2>Les repas de la semaine</h2>
          <Link to="/planning" className="btn ghost small">Ouvrir le planning →</Link>
        </div>
        <div className="home-week">
          {days.map((d) => {
            const iso = toISODate(d)
            return (
              <article key={iso} className={`home-day ${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''}`}>
                <header>
                  <span className="wd">{WEEKDAYS[d.getDay()]}</span>
                  <span className="num">{d.getDate()}</span>
                </header>
                {slots.map((slot) => {
                  const meals = items.filter((x) => x.day === iso && x.slot === slot)
                  const leftovers = cfg.weekdayLeftovers && isLeftoverSlot(d, slot) && !removedLeftovers.includes(iso)
                  return (
                    <div key={slot} className="home-slot">
                      <span className="slot-label">{SLOT_LABELS[slot]}</span>
                      {leftovers && <span className="home-meal note">Restes</span>}
                      {meals.map((m) => {
                        const r = m.recipe_id ? byId.get(m.recipe_id) : null
                        return r ? (
                          <Link key={m.id} to={`/recette/${r.id}`} className="home-meal">
                            {r.photo_url && <img src={r.photo_url} alt="" loading="lazy" />}
                            <span>{r.title}</span>
                          </Link>
                        ) : <span key={m.id} className="home-meal note">{m.note}</span>
                      })}
                      {!leftovers && meals.length === 0 && <span className="home-meal empty">—</span>}
                    </div>
                  )
                })}
              </article>
            )
          })}
        </div>
      </section>

      {featured.length > 0 && (
        <section>
          <div className="section-head">
            <h2>À l’honneur</h2>
            <span className="muted small">Une sélection qui change chaque jour</span>
          </div>
          <div className="featured">
            {featured.map((r, i) => (
              <Link key={r.id} to={`/recette/${r.id}`} className={`feat ${i === 0 ? 'big' : ''}`}>
                {r.photo_url ? <img src={r.photo_url} alt="" loading="lazy" /> : <div className="noimg">🍽️</div>}
                <div className="feat-body">
                  <strong>{r.title}</strong>
                  <span className="small">
                    {r.category_id ? categoryLabel(cats, r.category_id) : ''}
                    {r.rating ? ` · ${'★'.repeat(r.rating)}` : ''}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {latest.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Ajoutées récemment</h2>
            <Link to="/recettes" className="btn ghost small">Toutes les recettes →</Link>
          </div>
          <ul className="grid">
            {latest.map((r) => (
              <li key={r.id}>
                <Link to={`/recette/${r.id}`} className="tile">
                  {r.photo_url ? <img src={r.photo_url} alt="" loading="lazy" /> : <div className="noimg">🍽️</div>}
                  <div className="tile-body"><strong>{r.title}</strong></div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recipes && recipes.length === 0 && (
        <div className="card empty">
          <p>Aucune recette pour l’instant.</p>
          <Link to="/nouvelle" className="btn primary">Ajouter la première</Link>
        </div>
      )}
    </main>
  )
}
