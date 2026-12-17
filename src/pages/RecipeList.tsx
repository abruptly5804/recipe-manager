import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import CategorySelect from '../components/CategorySelect'
import { findYouTube } from '../lib/youtube'
import { listCategories, listRecipes } from '../lib/recipes'
import { categoryLabel, normalize, SOURCE_LABELS, type Category, type Recipe } from '../lib/types'

// Filtres « à compléter » : pour repérer les fiches à finir après un import.
const MISSING: { key: string; label: string; test: (r: Recipe) => boolean }[] = [
  { key: 'categorie', label: 'Sans catégorie', test: (r) => !r.category_id },
  { key: 'tag', label: 'Sans tag', test: (r) => r.tags.length === 0 },
  { key: 'note', label: 'Sans note', test: (r) => !r.rating },
  { key: 'photo', label: 'Sans photo', test: (r) => !r.photo_url },
  { key: 'temps', label: 'Sans temps', test: (r) => !r.prep_minutes && !r.cook_minutes },
]

export default function RecipeList() {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)
  const [error, setError] = useState('')
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const selected = params.getAll('tag')
  const cat = params.get('cat')
  const missing = params.getAll('manque')
  const [cats, setCats] = useState<Category[]>([])

  useEffect(() => {
    listRecipes().then(setRecipes).catch((e) => setError(e.message))
    listCategories().then(setCats).catch(() => {})
  }, [])

  // Une catégorie principale inclut ses sous-catégories.
  const catIds = useMemo(() => {
    if (!cat) return null
    return new Set([cat, ...cats.filter((c) => c.parent_id === cat).map((c) => c.id)])
  }, [cat, cats])

  const allTags = useMemo(() => {
    const count = new Map<string, number>()
    recipes?.forEach((r) => r.tags.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1)))
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [recipes])

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    return (recipes ?? []).filter((r) => {
      if (catIds && !(r.category_id && catIds.has(r.category_id))) return false
      if (!missing.every((k) => MISSING.find((m) => m.key === k)?.test(r) ?? true)) return false
      if (!selected.every((t) => r.tags.includes(t))) return false
      if (!q) return true
      const hay = normalize([r.title, r.description, r.source, ...r.ingredients, ...r.tags].join(' '))
      return q.split(/\s+/).every((w) => hay.includes(w))
    })
  }, [recipes, query, selected, catIds, missing.join()])

  function update(q: string, tags: string[], c: string | null = cat, miss: string[] = missing) {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (c) p.set('cat', c)
    tags.forEach((t) => p.append('tag', t))
    miss.forEach((m) => p.append('manque', m))
    setParams(p, { replace: true })
  }

  function toggle(tag: string) {
    update(query, selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag])
  }

  if (error) return <main className="page"><p className="error">{error}</p></main>
  if (!recipes) return <main className="page muted">Chargement…</main>

  return (
    <main className="page">
      <input
        className="search"
        type="search"
        placeholder="Rechercher une recette, un ingrédient…"
        value={query}
        onChange={(e) => update(e.target.value, selected)}
      />
      {cats.length > 0 && (
        <div className="filters">
          <CategorySelect categories={cats} value={cat} onChange={(c) => update(query, selected, c)} emptyLabel="Toutes les catégories" />
        </div>
      )}
      {allTags.length > 0 && (
        <div className="chips scroll">
          {allTags.map(([t, n]) => (
            <button key={t} className={`chip ${selected.includes(t) ? 'on' : ''}`} onClick={() => toggle(t)}>
              {t} <span className="count">{n}</span>
            </button>
          ))}
        </div>
      )}
      <div className="chips scroll missing">
        <span className="muted small">À compléter :</span>
        {MISSING.map((m) => {
          const on = missing.includes(m.key)
          const n = recipes.filter(m.test).length
          return (
            <button key={m.key} className={`chip ${on ? 'on' : ''}`} disabled={!n && !on}
              onClick={() => update(query, selected, cat, on ? missing.filter((k) => k !== m.key) : [...missing, m.key])}>
              {m.label} <span className="count">{n}</span>
            </button>
          )
        })}
      </div>
      <p className="muted small">{filtered.length} recette{filtered.length > 1 ? 's' : ''}</p>
      {recipes.length === 0 ? (
        <div className="card empty">
          <p>Aucune recette pour l’instant.</p>
          <Link to="/nouvelle" className="btn primary">Ajouter la première</Link>
        </div>
      ) : (
        <ul className="grid">
          {filtered.map((r) => (
            <li key={r.id}>
              <Link to={`/recette/${r.id}`} className="tile">
                {r.photo_url ? <img src={r.photo_url} alt="" loading="lazy" /> : <div className="noimg">🍽️</div>}
                {findYouTube(r.source_url, r.description, r.notes) && <span className="yt-badge">▶ vidéo</span>}
                <div className="tile-body">
                  <strong>{r.title}</strong>
                  {r.category_id && <span className="category-crumb">{categoryLabel(cats, r.category_id)}</span>}
                  <span className="muted small">{SOURCE_LABELS[r.source_type]}{r.source ? ` · ${r.source}` : ''}</span>
                  <div className="chips">{r.tags.slice(0, 4).map((t) => <span key={t} className="chip tiny">{t}</span>)}</div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
