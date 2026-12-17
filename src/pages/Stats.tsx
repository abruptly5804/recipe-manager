import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, listPlan, parseISODate, SLOT_LABELS, toISODate, type PlanItem } from '../lib/planning'
import { listCategories, listRecipes } from '../lib/recipes'
import { isMeal } from '../lib/suggest'
import { normalize, type Category, type Recipe } from '../lib/types'

const PERIODS = [
  { days: 30, label: '30 jours' },
  { days: 90, label: '3 mois' },
  { days: 365, label: '12 mois' },
  { days: 0, label: 'Tout' },
]

const fmt = (iso: string) => parseISODate(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })

export default function Stats() {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)
  const [cats, setCats] = useState<Category[]>([])
  const [plan, setPlan] = useState<PlanItem[]>([])
  const [days, setDays] = useState(90)
  const [error, setError] = useState('')
  const today = toISODate(new Date())

  useEffect(() => {
    listRecipes().then(setRecipes).catch((e) => setError(e.message))
    listCategories().then(setCats).catch(() => {})
    listPlan('2000-01-01', today).then(setPlan).catch((e) => setError(e.message))
  }, [today])

  const s = useMemo(() => {
    const byId = new Map((recipes ?? []).map((r) => [r.id, r]))
    const from = days ? toISODate(addDays(new Date(), -days + 1)) : '0000'
    const all = plan.filter((p) => p.day <= today)
    const inPeriod = all.filter((p) => p.day >= from)
    const withRecipe = inPeriod.filter((p) => p.recipe_id && byId.has(p.recipe_id))

    // Plats les plus faits sur la période.
    const count = new Map<string, { n: number; last: string }>()
    for (const p of withRecipe) {
      const c = count.get(p.recipe_id!) ?? { n: 0, last: '' }
      count.set(p.recipe_id!, { n: c.n + 1, last: p.day > c.last ? p.day : c.last })
    }
    const top = [...count.entries()].map(([id, c]) => ({ r: byId.get(id)!, ...c })).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).slice(0, 10)

    // Première fois de chaque recette (tout l'historique) → nouveautés de la période.
    const first = new Map<string, string>()
    const last = new Map<string, string>()
    const total = new Map<string, number>()
    for (const p of all) {
      if (!p.recipe_id) continue
      if (!first.has(p.recipe_id) || p.day < first.get(p.recipe_id)!) first.set(p.recipe_id, p.day)
      if (!last.has(p.recipe_id) || p.day > last.get(p.recipe_id)!) last.set(p.recipe_id, p.day)
      total.set(p.recipe_id, (total.get(p.recipe_id) ?? 0) + 1)
    }
    const news = [...first.entries()].filter(([id, d]) => d >= from && byId.has(id)).map(([id, d]) => ({ r: byId.get(id)!, d })).sort((a, b) => b.d.localeCompare(a.d))

    // Classiques oubliés : faits au moins 2 fois, pas depuis 2 mois.
    const twoMonths = toISODate(addDays(new Date(), -60))
    const forgotten = [...total.entries()].filter(([id, n]) => n >= 2 && last.get(id)! < twoMonths && byId.has(id))
      .map(([id, n]) => ({ r: byId.get(id)!, n, last: last.get(id)! })).sort((a, b) => a.last.localeCompare(b.last)).slice(0, 8)

    // Jamais faits (repas uniquement), dont « à tester ».
    const meals = (recipes ?? []).filter((r) => isMeal(r, cats))
    const never = meals.filter((r) => !first.has(r.id))
    const toTry = never.filter((r) => r.tags.some((t) => normalize(t) === 'a tester'))

    // Repas par mois (12 derniers mois) : recette, note libre.
    const months: { key: string; label: string; recipes: number; notes: number }[] = []
    const d0 = new Date()
    for (let k = 11; k >= 0; k--) {
      const d = new Date(d0.getFullYear(), d0.getMonth() - k, 1)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const ps = all.filter((p) => p.day.startsWith(key))
      months.push({ key, label: d.toLocaleDateString('fr-FR', { month: 'short' }), recipes: ps.filter((p) => p.recipe_id).length, notes: ps.filter((p) => !p.recipe_id).length })
    }

    // Par catégorie principale.
    const catOf = (r: Recipe) => {
      const c = cats.find((x) => x.id === r.category_id)
      return c?.parent_id ? cats.find((x) => x.id === c.parent_id)?.name ?? c.name : c?.name ?? 'Sans catégorie'
    }
    const byCat = new Map<string, number>()
    withRecipe.forEach((p) => { const n = catOf(byId.get(p.recipe_id!)!); byCat.set(n, (byCat.get(n) ?? 0) + 1) })

    // Par repas (déjeuner / dîner…).
    const bySlot = new Map<string, number>()
    inPeriod.forEach((p) => bySlot.set(p.slot, (bySlot.get(p.slot) ?? 0) + 1))

    const added = (recipes ?? []).filter((r) => r.created_at.slice(0, 10) >= from).length
    const variety = withRecipe.length ? Math.round((count.size / withRecipe.length) * 100) : 0
    return { inPeriod, withRecipe, top, news, forgotten, never, toTry, months, byCat, bySlot, added, variety, distinct: count.size }
  }, [recipes, cats, plan, days, today])

  if (error) return <main className="page"><p className="error">{error}</p></main>
  if (!recipes) return <main className="page muted">Chargement…</main>

  const maxMonth = Math.max(1, ...s.months.map((m) => m.recipes + m.notes))
  const maxCat = Math.max(1, ...s.byCat.values())

  return (
    <main className="page stats">
      <div className="section-head">
        <h1>Statistiques</h1>
        <div className="segmented">
          {PERIODS.map((p) => <button key={p.days} className={days === p.days ? 'on' : ''} onClick={() => setDays(p.days)}>{p.label}</button>)}
        </div>
      </div>

      <div className="kpis">
        <div className="kpi"><strong>{s.inPeriod.length}</strong><span>repas planifiés</span></div>
        <div className="kpi"><strong>{s.distinct}</strong><span>recettes différentes</span></div>
        <div className="kpi"><strong>{s.news.length}</strong><span>nouveautés essayées</span></div>
        <div className="kpi"><strong>{s.added}</strong><span>recettes ajoutées</span></div>
        <div className="kpi" title="Recettes différentes ÷ repas avec recette"><strong>{s.variety} %</strong><span>de variété</span></div>
      </div>

      <div className="stats-grid">
        <section className="card">
          <h2>🏆 Les plus faits</h2>
          {s.top.length === 0 ? <p className="muted small">Pas encore de repas planifié sur cette période.</p> : (
            <ol className="rank">
              {s.top.map(({ r, n, last }) => (
                <li key={r.id}>
                  <Link to={`/recette/${r.id}`}>{r.title}</Link>
                  <span className="bar" style={{ width: `${(n / s.top[0].n) * 100}%` }} />
                  <span className="muted small">{n}× · dernière fois le {fmt(last)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card">
          <h2>✨ Nouveautés essayées</h2>
          {s.news.length === 0 ? <p className="muted small">Aucune nouvelle recette sur cette période.</p> : (
            <ul className="plain">
              {s.news.slice(0, 10).map(({ r, d }) => (
                <li key={r.id}><Link to={`/recette/${r.id}`}>{r.title}</Link> <span className="muted small">· le {fmt(d)}{r.rating ? ` · ${'★'.repeat(r.rating)}` : ' · pas encore notée'}</span></li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>💭 Classiques oubliés</h2>
          <p className="muted small">Faits au moins 2 fois, mais pas depuis 2 mois.</p>
          {s.forgotten.length === 0 ? <p className="muted small">Rien d’oublié pour l’instant.</p> : (
            <ul className="plain">
              {s.forgotten.map(({ r, n, last }) => <li key={r.id}><Link to={`/recette/${r.id}`}>{r.title}</Link> <span className="muted small">· {n}× · dernière fois le {fmt(last)}</span></li>)}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>🧪 Jamais faits</h2>
          <p className="muted small">{s.never.length} plat{s.never.length > 1 ? 's' : ''} jamais planifié{s.never.length > 1 ? 's' : ''}, dont {s.toTry.length} « à tester ».</p>
          <ul className="plain">
            {(s.toTry.length ? s.toTry : s.never).slice(0, 8).map((r) => <li key={r.id}><Link to={`/recette/${r.id}`}>{r.title}</Link></li>)}
          </ul>
          {s.never.length > 0 && <Link to="/planning" className="btn small">Les planifier →</Link>}
        </section>

        <section className="card wide">
          <h2>📅 Repas par mois</h2>
          <div className="months">
            {s.months.map((m) => (
              <div key={m.key} className="month" title={`${m.recipes} avec recette, ${m.notes} notes libres (restes, resto…)`}>
                <div className="stack-bar" style={{ height: `${((m.recipes + m.notes) / maxMonth) * 100}%` }}>
                  <span className="b-notes" style={{ flex: m.notes }} />
                  <span className="b-recipes" style={{ flex: m.recipes }} />
                </div>
                <small>{m.label}</small>
              </div>
            ))}
          </div>
          <p className="legend small"><span className="b-recipes" /> avec recette <span className="b-notes" /> note libre (restes, resto…)</p>
        </section>

        <section className="card">
          <h2>🍽️ Par catégorie</h2>
          {s.byCat.size === 0 ? <p className="muted small">—</p> : (
            <ul className="hbars">
              {[...s.byCat.entries()].sort((a, b) => b[1] - a[1]).map(([n, v]) => (
                <li key={n}><span>{n}</span><span className="hbar"><span style={{ width: `${(v / maxCat) * 100}%` }} /></span><span className="muted small">{v}</span></li>
              ))}
            </ul>
          )}
          {s.bySlot.size > 0 && (
            <p className="muted small">
              {[...s.bySlot.entries()].map(([k, v]) => `${SLOT_LABELS[k as keyof typeof SLOT_LABELS] ?? k} : ${v}`).join(' · ')}
            </p>
          )}
        </section>
      </div>
    </main>
  )
}
