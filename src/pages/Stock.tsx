import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toISODate } from '../lib/planning'
import { listRecipes } from '../lib/recipes'
import { addShopping, getAisleMemory, getAisles, listShopping, ingredientKey } from '../lib/shopping'
import { addStock, CATEGORIES, OTHER_CATEGORY, categoryOf, LEVEL_LABELS, STOCK_UNITS, listStock, monthsSince, removeStock, updateStock, type Level, type Place, type StockItem } from '../lib/stock'
import { normalize, type Recipe } from '../lib/types'
import Cellar from './Cellar'

const LEVELS: Level[] = ['ok', 'bas', 'vide']

export default function Stock() {
  const [params, setParams] = useSearchParams()
  const lieu = params.get('lieu')
  const cave = lieu === 'cave'
  const place: Place = lieu === 'congelateur' || lieu === 'apero' ? lieu : 'placard'
  const [items, setItems] = useState<StockItem[] | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [inCart, setInCart] = useState<Set<string>>(new Set())
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState('') // vide = devinée d'après le nom
  const [portions, setPortions] = useState('2')
  const [frozenOn, setFrozenOn] = useState(toISODate(new Date()))
  const [filter, setFilter] = useState('')
  // Catégories dépliées, mémorisées par espace (tout est replié par défaut pour éviter de longues listes).
  const [openCats, setOpenCats] = useState<Set<string>>(new Set())
  useEffect(() => {
    try { setOpenCats(new Set(JSON.parse(localStorage.getItem(`reserves:ouverts:${place}`) ?? '[]'))) } catch { setOpenCats(new Set()) }
  }, [place])
  function saveOpen(next: Set<string>) {
    setOpenCats(next)
    localStorage.setItem(`reserves:ouverts:${place}`, JSON.stringify([...next]))
  }
  const toggleCat = (name: string) => { const n = new Set(openCats); if (n.has(name)) n.delete(name); else n.add(name); saveOpen(n) }
  const [qtyEdit, setQtyEdit] = useState<string | null>(null) // produit dont on règle la quantité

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
      : { place, label: label.trim(), level: 'ok', category: category.trim() || null }))
    if (item) {
      setItems((xs) => [...(xs ?? []), item].sort((a, b) => a.label.localeCompare(b.label, 'fr')))
      setLabel('')
      setCategory('')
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

  // Quantité suivie : 0 = épuisé, sinon en stock.
  async function setQuantity(it: StockItem, q: number | null) {
    const quantity = q === null ? null : Math.max(0, Math.round(q * 100) / 100)
    await patch(it, { quantity, level: quantity === null ? it.level : quantity === 0 ? 'vide' : 'ok' })
  }
  const unitText = (it: StockItem) => (it.unit ? ` ${it.unit}` : '')
  const step = (it: StockItem) => (['g', 'ml'].includes(it.unit ?? '') ? 50 : it.unit === 'cl' ? 10 : it.unit === 'kg' || it.unit === 'L' ? 0.5 : 1)

  const list = (items ?? [])
    .filter((x) => x.place === place)
    .filter((x) => !filter || normalize(x.label).includes(normalize(filter)))
  const freezer = (items ?? []).filter((x) => x.place === 'congelateur')
  const pantry = (items ?? []).filter((x) => x.place === 'placard')
  const toBuy = pantry.filter((x) => x.level !== 'ok').length
  const apero = (items ?? []).filter((x) => x.place === 'apero')
  const aperoToBuy = apero.filter((x) => x.level !== 'ok').length

  // Catégories : celles proposées d'abord (dans leur ordre), puis les vôtres par ordre alphabétique, « Autres » à la fin.
  const suggested = place === 'congelateur' ? [] : CATEGORIES[place].map((c) => c.name)
  const used = [...new Set((items ?? []).filter((x) => x.place === place).map(categoryOf))]
  const allCategories = [...suggested, ...used.filter((c) => !suggested.includes(c) && c !== OTHER_CATEGORY).sort((a, b) => a.localeCompare(b, 'fr')), OTHER_CATEGORY]
  const groups = allCategories
    .map((name) => ({ name, items: list.filter((x) => categoryOf(x) === name).sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || a.label.localeCompare(b.label, 'fr')) }))
    .filter((g) => g.items.length > 0)

  const tabs = (
    <div className="segmented" role="tablist">
      <button className={!cave && place === 'placard' ? 'on' : ''} onClick={() => setParams({})}>🫙 Placards {toBuy > 0 && <span className="count warn">{toBuy}</span>}</button>
      <button className={!cave && place === 'congelateur' ? 'on' : ''} onClick={() => setParams({ lieu: 'congelateur' })}>🧊 Congélateur <span className="count">{freezer.reduce((n, x) => n + (x.portions ?? 1), 0)}</span></button>
      <button className={!cave && place === 'apero' ? 'on' : ''} onClick={() => setParams({ lieu: 'apero' })}>🍸 Apéro {aperoToBuy > 0 && <span className="count warn">{aperoToBuy}</span>}</button>
      <button className={cave ? 'on' : ''} onClick={() => setParams({ lieu: 'cave' })}>🍷 Cave</button>
    </div>
  )

  if (cave) return (
    <main className="page narrow stock">
      <h1>Réserves</h1>
      {tabs}
      <Cellar embedded />
    </main>
  )

  return (
    <main className="page narrow stock">
      <h1>Réserves</h1>
      {tabs}
      {error && <p className="error">{error}</p>}
      {info && <p className="status" onClick={() => setInfo('')}>{info}</p>}

      <form className="card stack stock-add" onSubmit={add}>
        <input
          list={place === 'congelateur' ? 'recipe-titles' : undefined}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={place === 'congelateur' ? 'Plat congelé, ex. Chili con carne' : place === 'apero' ? 'Boisson ou grignotage, ex. Sirop de grenadine, tonic, chips…' : 'Produit, ex. Huile d’olive, cumin, sel…'}
        />
        {place !== 'congelateur' && (
          <input list="stock-categories" value={category} onChange={(e) => setCategory(e.target.value)}
            placeholder={label.trim() ? `Catégorie : ${categoryOf({ label, category: null, place })} (modifiable)` : 'Catégorie (devinée d’après le nom si vide)'} />
        )}
        <datalist id="stock-categories">{allCategories.map((c) => <option key={c} value={c} />)}</datalist>
        <datalist id="recipe-titles">{recipes.map((r) => <option key={r.id} value={r.title} />)}</datalist>
        {place === 'congelateur' && (
          <div className="row">
            <label>Portions<input type="number" min={1} max={50} value={portions} onChange={(e) => setPortions(e.target.value)} /></label>
            <label>Congelé le<input type="date" value={frozenOn} onChange={(e) => setFrozenOn(e.target.value)} /></label>
          </div>
        )}
        <button className="btn primary" disabled={!label.trim()}>Ajouter {place === 'congelateur' ? 'au congélateur' : place === 'apero' ? 'à l’apéro' : 'aux placards'}</button>
      </form>

      {(items?.filter((x) => x.place === place).length ?? 0) > 8 && (
        <div className="stock-tools">
          <input type="search" className="search" placeholder="Chercher un produit…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {place !== 'congelateur' && (
            <button className="btn small" onClick={() => saveOpen(openCats.size >= groups.length ? new Set() : new Set(groups.map((g) => g.name)))}>
              {openCats.size >= groups.length ? 'Tout replier' : 'Tout déplier'}
            </button>
          )}
        </div>
      )}

      {!items ? <p className="muted">Chargement…</p> : list.length === 0 ? (
        <p className="muted">{place === 'congelateur'
          ? 'Le congélateur est vide. Ajoute ici tes plats de restes congelés : ils seront proposés dans les repas.'
          : place === 'apero'
            ? 'Range ici ce qu’il faut pour l’apéro : sirops, sodas, bières, alcools, grignotage… (les vins sont dans l’onglet 🍷 Cave).'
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
        groups.map((g) => (
          <section key={g.name} className={`stock-group ${filter || openCats.has(g.name) ? 'open' : ''}`}>
            <h2 className="stock-cat">
              <button type="button" onClick={() => toggleCat(g.name)} aria-expanded={!!filter || openCats.has(g.name)}>
                <span className="chev" aria-hidden="true">▸</span> {g.name}
                <span className="muted small">{g.items.length}</span>
                {g.items.some((x) => x.level !== 'ok') && <span className="count warn">{g.items.filter((x) => x.level !== 'ok').length} à racheter</span>}
              </button>
            </h2>
            {(filter || openCats.has(g.name)) && <ul className="stock-list">
              {g.items.map((it) => (
                <li key={it.id} className={`stock-item level-${it.level}`}>
                  <div className="stock-main"><strong>{it.label}</strong>
                    {it.quantity !== null && it.pack_size && <span className="small muted">vendu par {String(it.pack_size).replace('.', ',')}{unitText(it)}</span>}
                    {inCart.has(ingredientKey(it.label)) && <span className="small muted">🛒 dans la liste</span>}
                  </div>
                  {it.quantity !== null ? (
                    <span className="portions" title="Quantité en stock">
                      <button className="icon" onClick={() => setQuantity(it, Number(it.quantity) - step(it))} aria-label="Moins">−</button>
                      <strong>{String(it.quantity).replace('.', ',')}{unitText(it)}</strong>
                      <button className="icon" onClick={() => setQuantity(it, Number(it.quantity) + step(it))} aria-label="Plus">+</button>
                    </span>
                  ) : (
                    <div className="segmented tiny" role="group" aria-label="Niveau">
                      {LEVELS.map((l) => (
                        <button key={l} className={it.level === l ? `on l-${l}` : ''} onClick={() => setLevel(it, l)}>{LEVEL_LABELS[l]}</button>
                      ))}
                    </div>
                  )}
                  <button className="icon" onClick={() => setQtyEdit(qtyEdit === it.id ? null : it.id)} title="Quantité et conditionnement" aria-label="Quantité et conditionnement">✎</button>
                  {!inCart.has(ingredientKey(it.label)) && <button className="icon" onClick={() => toCart(it)} title="Ajouter aux courses" aria-label="Ajouter aux courses">🛒</button>}
                  <button className="icon" onClick={() => remove(it)} aria-label="Retirer">✕</button>
                  {qtyEdit === it.id && (
                    <div className="stock-qty-edit">
                      <label>En stock
                        <input inputMode="decimal" defaultValue={it.quantity ?? ''} placeholder="vide = suivi par niveau"
                          onBlur={(e) => setQuantity(it, e.target.value.trim() ? Number(e.target.value.replace(',', '.')) : null)} />
                      </label>
                      <label>Unité
                        <select value={it.unit ?? ''} onChange={(e) => patch(it, { unit: e.target.value || null })}>
                          {STOCK_UNITS.map((u) => <option key={u} value={u}>{u || 'pièce(s)'}</option>)}
                        </select>
                      </label>
                      <label>Vendu par
                        <input inputMode="decimal" defaultValue={it.pack_size ?? ''} placeholder="ex. 6"
                          onBlur={(e) => patch(it, { pack_size: e.target.value.trim() ? Number(e.target.value.replace(',', '.')) || null : null })} />
                      </label>
                      <label className="wide">Catégorie
                        <input list="stock-categories" defaultValue={it.category ?? ''} placeholder={categoryOf({ ...it, category: null })}
                          onBlur={(e) => { const c = e.target.value.trim() || null; if (c !== it.category) patch(it, { category: c }) }} />
                      </label>
                      <p className="muted small">Avec une quantité, la liste de courses calcule ce qui manque pour les recettes des repas prévus, arrondi au conditionnement (ex. il en faut 5, 3 en stock, vendu par 6 → 6 à acheter).</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>}
          </section>
        ))
      )}
    </main>
  )
}
