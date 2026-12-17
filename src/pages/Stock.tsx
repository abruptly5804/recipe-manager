import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toISODate } from '../lib/planning'
import { listRecipes } from '../lib/recipes'
import { addShopping, getAisleMemory, getAisles, listShopping, ingredientKey } from '../lib/shopping'
import { addStock, LEVEL_LABELS, listStock, monthsSince, removeStock, updateStock, type Level, type Place, type StockItem } from '../lib/stock'
import { normalize, type Recipe } from '../lib/types'

const LEVELS: Level[] = ['ok', 'bas', 'vide']

export default function Stock() {
  const [params, setParams] = useSearchParams()
  const place: Place = params.get('lieu') === 'placard' ? 'placard' : 'congelateur'
  const [items, setItems] = useState<StockItem[] | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [inCart, setInCart] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [label, setLabel] = useState('')
  const [portions, setPortions] = useState('2')
  const [frozenOn, setFrozenOn] = useState(toISODate(new Date()))
  const [filter, setFilter] = useState('')

  useEffect(() => {
    listStock().then(setItems).catch((e) => setError(e.message))
    listRecipes().then(setRecipes).catch(() => {})
    listShopping().then((s) => setInCart(new Set(s.filter((x) => !x.checked).map((x) => ingredientKey(x.label))))).catch(() => {})
  }, [])

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setError('')
    try {
      return await action()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // Si le nom correspond exactement à une recette, le plat congelé y est relié (lien vers la fiche).
  const recipeByTitle = useMemo(() => new Map(recipes.map((r) => [normalize(r.title), r])), [recipes])

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!label.trim()) return
    const r = recipeByTitle.get(normalize(label.trim()))
    const item = await run(() => addStock(place === 'congelateur'
      ? { place, label: label.trim(), recipe_id: r?.id ?? null, portions: Math.max(0, parseInt(portions) || 0) || null, frozen_on: frozenOn || null }
      : { place, label: label.trim(), level: 'ok' }))
    if (item) {
      setItems((xs) => [...(xs ?? []), item].sort((a, b) => a.label.localeCompare(b.label, 'fr')))
      setLabel('')
    }
  }

  async function patch(it: StockItem, p: Partial<StockItem>) {
    setItems((xs) => (xs ?? []).map((x) => (x.id === it.id ? { ...x, ...p } : x)))
    await run(() => updateStock(it.id, p))
  }

  async function remove(it: StockItem) {
    setItems((xs) => (xs ?? []).filter((x) => x.id !== it.id))
    await run(() => removeStock(it.id))
  }

  // Une portion mangée : quand il n'en reste plus, le plat quitte le congélateur.
  async function eat(it: StockItem) {
    const left = (it.portions ?? 1) - 1
    if (left <= 0) {
      if (confirm(`C'était la dernière portion de « ${it.label} ». Le retirer du congélateur ?`)) await remove(it)
    } else await patch(it, { portions: left })
  }

  async function toCart(it: StockItem) {
    const [memory, aisles] = await Promise.all([getAisleMemory(), getAisles()])
    const added = await run(() => addShopping([{ label: it.label }], memory, aisles))
    if (added) {
      setInCart((s) => new Set([...s, ingredientKey(it.label)]))
      setInfo(`« ${it.label} » ajouté à la liste de courses.`)
    }
  }

  async function setLevel(it: StockItem, level: Level) {
    await patch(it, { level })
    // Bientôt fini ou épuisé : on propose de l'ajouter aux courses s'il n'y est pas déjà.
    if (level !== 'ok' && !inCart.has(ingredientKey(it.label)) && confirm(`Ajouter « ${it.label} » à la liste de courses ?`)) await toCart(it)
  }

  const list = (items ?? [])
    .filter((x) => x.place === place)
    .filter((x) => !filter || normalize(x.label).includes(normalize(filter)))
  const freezer = (items ?? []).filter((x) => x.place === 'congelateur')
  const pantry = (items ?? []).filter((x) => x.place === 'placard')
  const toBuy = pantry.filter((x) => x.level !== 'ok').length

  return (
    <main className="page narrow stock">
      <h1>Réserves</h1>
      <div className="segmented" role="tablist">
        <button className={place === 'congelateur' ? 'on' : ''} onClick={() => setParams({})}>🧊 Congélateur <span className="count">{freezer.reduce((n, x) => n + (x.portions ?? 1), 0)}</span></button>
        <button className={place === 'placard' ? 'on' : ''} onClick={() => setParams({ lieu: 'placard' })}>🫙 Placards {toBuy > 0 && <span className="count warn">{toBuy}</span>}</button>
      </div>
      {error && <p className="error">{error}</p>}
      {info && <p className="status" onClick={() => setInfo('')}>{info}</p>}

      <form className="card stack stock-add" onSubmit={add}>
        <input
          list={place === 'congelateur' ? 'recipe-titles' : undefined}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={place === 'congelateur' ? 'Plat congelé, ex. Chili con carne' : 'Produit, ex. Huile d’olive, cumin, sel…'}
        />
        <datalist id="recipe-titles">{recipes.map((r) => <option key={r.id} value={r.title} />)}</datalist>
        {place === 'congelateur' && (
          <div className="row">
            <label>Portions<input type="number" min={1} max={50} value={portions} onChange={(e) => setPortions(e.target.value)} /></label>
            <label>Congelé le<input type="date" value={frozenOn} onChange={(e) => setFrozenOn(e.target.value)} /></label>
          </div>
        )}
        <button className="btn primary" disabled={!label.trim()}>Ajouter {place === 'congelateur' ? 'au congélateur' : 'aux placards'}</button>
      </form>

      {(items?.filter((x) => x.place === place).length ?? 0) > 8 && (
        <input type="search" className="search" placeholder="Filtrer…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      )}

      {!items ? <p className="muted">Chargement…</p> : list.length === 0 ? (
        <p className="muted">{place === 'congelateur'
          ? 'Le congélateur est vide. Ajoute ici tes plats de restes congelés : ils seront proposés dans le planning.'
          : 'Ajoute les ingrédients que tu as toujours (huiles, épices, sel, poivre…) : ils ne seront plus proposés dans la liste de courses.'}</p>
      ) : place === 'congelateur' ? (
        <ul className="stock-list">
          {list.map((it) => {
            const age = monthsSince(it.frozen_on)
            const r = it.recipe_id ? recipes.find((x) => x.id === it.recipe_id) : null
            return (
              <li key={it.id} className="stock-item">
                <div className="stock-main">
                  {r ? <Link to={`/recette/${r.id}`}>{it.label}</Link> : <strong>{it.label}</strong>}
                  <span className={`small ${age >= 3 ? 'warn' : 'muted'}`}>
                    {it.frozen_on ? `congelé le ${new Date(it.frozen_on).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : ''}
                    {age >= 3 ? ` · ${age} mois, à manger vite` : ''}
                  </span>
                </div>
                <span className="portions" title="Portions restantes">
                  <button className="icon" onClick={() => patch(it, { portions: Math.max(1, (it.portions ?? 1) - 1) })} aria-label="Une portion de moins">−</button>
                  <strong>{it.portions ?? 1}</strong>
                  <button className="icon" onClick={() => patch(it, { portions: (it.portions ?? 1) + 1 })} aria-label="Une portion de plus">+</button>
                </span>
                <button className="btn small" onClick={() => eat(it)} title="Une portion mangée">🍽️ Mangé</button>
                <button className="icon" onClick={() => remove(it)} aria-label="Retirer">✕</button>
              </li>
            )
          })}
        </ul>
      ) : (
        <ul className="stock-list">
          {[...list].sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || a.label.localeCompare(b.label, 'fr')).map((it) => (
            <li key={it.id} className={`stock-item level-${it.level}`}>
              <div className="stock-main"><strong>{it.label}</strong>
                {inCart.has(ingredientKey(it.label)) && <span className="small muted">🛒 dans la liste</span>}
              </div>
              <div className="segmented tiny" role="group" aria-label="Niveau">
                {LEVELS.map((l) => (
                  <button key={l} className={it.level === l ? `on l-${l}` : ''} onClick={() => setLevel(it, l)}>{LEVEL_LABELS[l]}</button>
                ))}
              </div>
              {!inCart.has(ingredientKey(it.label)) && <button className="icon" onClick={() => toCart(it)} title="Ajouter aux courses" aria-label="Ajouter aux courses">🛒</button>}
              <button className="icon" onClick={() => remove(it)} aria-label="Retirer">✕</button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
