import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { listRecipes } from '../lib/recipes'
import { normalize, SOURCE_LABELS, type Recipe } from '../lib/types'

export default function RecipeList() {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null)
  const [error, setError] = useState('')
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const selected = params.getAll('tag')

  useEffect(() => {
    listRecipes().then(setRecipes).catch((e) => setError(e.message))
  }, [])

  const allTags = useMemo(() => {
    const count = new Map<string, number>()
    recipes?.forEach((r) => r.tags.forEach((t) => count.set(t, (count.get(t) ?? 0) + 1)))
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [recipes])

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    return (recipes ?? []).filter((r) => {
      if (!selected.every((t) => r.tags.includes(t))) return false
      if (!q) return true
      const hay = normalize([r.title, r.description, r.source, ...r.ingredients, ...r.tags].join(' '))
      return q.split(/\s+/).every((w) => hay.includes(w))
    })
  }, [recipes, query, selected])

  function update(q: string, tags: string[]) {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    tags.forEach((t) => p.append('tag', t))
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
      {allTags.length > 0 && (
        <div className="chips scroll">
          {allTags.map(([t, n]) => (
            <button key={t} className={`chip ${selected.includes(t) ? 'on' : ''}`} onClick={() => toggle(t)}>
              {t} <span className="count">{n}</span>
            </button>
          ))}
        </div>
      )}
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
                <div className="tile-body">
                  <strong>{r.title}</strong>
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
