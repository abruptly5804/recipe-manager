import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  addDays, DEFAULT_SETTINGS, getPlanningSettings, getRemovedLeftovers, isLeftoverSlot, listPlan,
  SLOT_LABELS, toISODate, WEEKDAYS, type PlanItem, type PlanningSettings,
} from '../lib/planning'
import { listCategories, listRecipes } from '../lib/recipes'
import { rankRecipes } from '../lib/suggest'
import { aisleEmoji, getAisleEmojis, getAisles, listShopping, OTHER, updateShopping, type AisleEmojis, type ShoppingItem } from '../lib/shopping'
import { categoryLabel, type Category, type Recipe } from '../lib/types'

export default function Home() {
  const navigate = useNavigate()
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)
  const [cats, setCats] = useState<Category[]>([])
  const [cfg, setCfg] = useState<PlanningSettings>(DEFAULT_SETTINGS)
  const [items, setItems] = useState<PlanItem[]>([])
  const [recent, setRecent] = useState<PlanItem[]>([])
  const [removedLeftovers, setRemovedLeftovers] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [shop, setShop] = useState<ShoppingItem[] | null>(null)
  const [aisles, setAisles] = useState<string[]>([])
  const [emojis, setEmojis] = useState<AisleEmojis>({})
  const [error, setError] = useState('')

  const now = new Date()
  const today = toISODate(now)
  // Aujourd'hui au milieu, avec 2 jours avant et 2 jours après.
  const days = Array.from({ length: 5 }, (_, i) => addDays(now, i - 2))

  useEffect(() => {
    listRecipes().then(setRecipes).catch((e) => setError(e.message))
    listCategories().then(setCats).catch(() => {})
    getRemovedLeftovers().then(setRemovedLeftovers).catch(() => {})
    getPlanningSettings().then(setCfg).catch(() => {})
    listShopping().then(setShop).catch(() => setShop([]))
    getAisles().then(setAisles).catch(() => {})
    getAisleEmojis().then(setEmojis).catch(() => {})
    // Les 3 dernières semaines : pour ne pas remettre en avant un plat mangé récemment.
    listPlan(toISODate(addDays(now, -60)), toISODate(addDays(now, -1))).then(setRecent).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const from = toISODate(days[0])
  const to = toISODate(days[days.length - 1])
  useEffect(() => {
    listPlan(from, to).then(setItems).catch((e) => setError(e.message))
  }, [from, to])

  const byId = useMemo(() => new Map((recipes ?? []).map((r) => [r.id, r])), [recipes])

  // « À l'honneur » : repas de saison, bien notés, pas mangés récemment (même calcul que les suggestions du planning).
  const featured = useMemo(() => {
    if (!recipes) return []
    const planned = new Set(items.map((x) => x.recipe_id).filter(Boolean))
    return rankRecipes(recipes, cats, [...recent, ...items], today)
      .filter((s) => !planned.has(s.recipe.id))
      .slice(0, 3) // un grand encart et deux petits
      .map((s) => s.recipe)
  }, [recipes, cats, recent, items, today])

  const latest = useMemo(
    () => [...(recipes ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 4),
    [recipes],
  )

  // Liste de courses : articles à acheter, rangés par rayon ; on en montre une dizaine.
  const toBuy = (shop ?? []).filter((x) => !x.checked)
  const aisleOf = (x: ShoppingItem) => (x.aisle && aisles.includes(x.aisle) ? x.aisle : OTHER)
  const shopGroups: { aisle: string; items: ShoppingItem[] }[] = []
  let shown = 0
  for (const a of aisles.length ? aisles : [OTHER]) {
    const its = toBuy.filter((x) => aisleOf(x) === a).slice(0, Math.max(0, 10 - shown))
    if (its.length) { shopGroups.push({ aisle: a, items: its }); shown += its.length }
  }
  async function check(it: ShoppingItem) {
    setShop((xs) => (xs ?? []).map((x) => (x.id === it.id ? { ...x, checked: true } : x)))
    await updateShopping(it.id, { checked: true }).catch((e) => setError(e.message))
  }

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
          <h2>Les repas autour d’aujourd’hui</h2>
          <Link to="/planning" className="btn ghost small">Voir les repas →</Link>
        </div>
        <div className="home-week" style={{ ['--rows' as string]: slots.length + 1 }}>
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

      <div className="home-split">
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
        <section className="home-shop">
          <div className="section-head">
            <h2>Courses</h2>
            <Link to="/courses" className="btn ghost small">Voir la liste →</Link>
          </div>
          <div className="card">
            {!shop ? <p className="muted small">Chargement…</p> : toBuy.length === 0 ? (
              <p className="muted small">La liste est vide. <Link to="/courses">Ajouter les ingrédients des repas prévus</Link></p>
            ) : (
              <>
                {shopGroups.map((g) => (
                  <div key={g.aisle} className="home-shop-group">
                    <span className="home-shop-aisle">{aisleEmoji(g.aisle, emojis)} {g.aisle}</span>
                    {g.items.map((it) => (
                      <label key={it.id} className="home-shop-item">
                        <input type="checkbox" checked={false} onChange={() => check(it)} />
                        <span>{it.quantity ? <strong>{String(it.quantity).replace('.', ',')}{it.unit ? ` ${it.unit}` : ' ×'} </strong> : null}{it.label}</span>
                      </label>
                    ))}
                  </div>
                ))}
                {toBuy.length > shown && <Link to="/courses" className="small">+ {toBuy.length - shown} autre{toBuy.length - shown > 1 ? 's' : ''} article{toBuy.length - shown > 1 ? 's' : ''}</Link>}
              </>
            )}
          </div>
        </section>
      </div>

      {latest.length > 0 && (
        <section>
          <div className="section-head">
            <h2>Ajoutées récemment</h2>
            <span>
            <Link to="/stats" className="btn ghost small">📊 Statistiques</Link>
            <Link to="/recettes" className="btn ghost small">Toutes les recettes →</Link>
          </span>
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
