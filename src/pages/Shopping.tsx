import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { addDays, formatShort, listPlan, parseISODate, toISODate } from '../lib/planning'
import { listRecipes } from '../lib/recipes'
import AisleManager from '../components/AisleManager'
import ShoppingDetails from '../components/ShoppingDetails'
import { deletePhoto } from '../lib/recipes'
import {
  addShopping, aisleEmoji, AISLES, formatQuantity, getAisleEmojis, getAisleMemory, getAisles, ingredientKey, listShopping, OTHER, rememberAisle, removeShopping,
  updateShopping, type AisleEmojis, type AisleMemory, type ShoppingItem,
} from '../lib/shopping'
import { parseQuantity, toBase } from '../lib/cooking'
import { findInPantry, listStock, type StockItem } from '../lib/stock'
import type { Recipe } from '../lib/types'

interface Proposal {
  key: string
  label: string
  recipe_id: string
  plan_day: string
  recipeTitle: string
  already: boolean // déjà présent (non coché) dans la liste
  pantry: string | null // produit des placards correspondant (en stock)
  quantity?: number | null
  unit?: string | null
  note?: string | null
  keep: boolean
}

interface Props {
  embedded?: boolean // affichée dans le volet du planning
  defaultFrom?: string
  defaultTo?: string
}

export default function Shopping({ embedded = false, defaultFrom, defaultTo }: Props = {}) {
  const [items, setItems] = useState<ShoppingItem[] | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [from, setFrom] = useState(defaultFrom ?? toISODate(new Date()))
  const [to, setTo] = useState(defaultTo ?? toISODate(addDays(new Date(), 6)))
  useEffect(() => { if (defaultFrom) setFrom(defaultFrom) }, [defaultFrom])
  useEffect(() => { if (defaultTo) setTo(defaultTo) }, [defaultTo])
  const [proposals, setProposals] = useState<Proposal[] | null>(null)
  const [aisles, setAisles] = useState<string[]>([...AISLES])
  const [memory, setMemory] = useState<AisleMemory>({})
  const [manage, setManage] = useState(false)
  const [emojis, setEmojis] = useState<AisleEmojis>({})
  const [open, setOpen] = useState<string | null>(null) // article dont les détails sont ouverts

  useEffect(() => {
    listShopping().then(setItems).catch((e) => setError(e.message))
    listRecipes().then(setRecipes).catch(() => {})
    getAisles().then(setAisles).catch(() => {})
    getAisleMemory().then(setMemory).catch(() => {})
    getAisleEmojis().then(setEmojis).catch(() => {})
  }, [])

  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setError('')
    try {
      return await action()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  // Ingrédients des recettes prévues sur la période : on les montre d'abord, pour décocher ce qu'on a déjà.
  async function prepare() {
    const plan = await run(() => listPlan(from, to))
    if (!plan) return
    const inList = new Set((items ?? []).filter((i) => !i.checked).map((i) => ingredientKey(i.label)))
    // Ce qui est en stock dans les placards n'est pas coché d'office.
    const allPantry = (await listStock().catch(() => [])).filter((s) => s.place !== 'congelateur')
    // Produits suivis en quantité : on compare ce qu'il faut à ce qu'il y a.
    const counted = allPantry.filter((s) => s.quantity !== null)
    const pantry = allPantry.filter((s) => s.quantity === null && s.level === 'ok')
    const needs = new Map<string, { item: StockItem; need: number; base: '' | 'g' | 'ml'; ok: boolean; from: string[] }>()
    const list: Proposal[] = []
    for (const p of plan) {
      const r = p.recipe_id ? byId.get(p.recipe_id) : null
      if (!r) continue
      for (const ing of r.ingredients) {
        if (!ing.trim()) continue
        const key = ingredientKey(ing)
        const already = inList.has(key)
        const tracked = findInPantry(ing, counted)
        if (tracked) {
          const q = parseQuantity(ing)
          const stockBase = toBase(Number(tracked.quantity), tracked.unit ?? '')
          const n = needs.get(tracked.id) ?? { item: tracked, need: 0, base: stockBase?.base ?? '', ok: !!stockBase, from: [] }
          if (q && stockBase && q.base === stockBase.base) n.need += q.n
          else n.ok = false // quantité illisible ou unités différentes : on laisse l'ingrédient tel quel
          if (!n.from.includes(r.title)) n.from.push(r.title)
          needs.set(tracked.id, n)
          list.push({ key, label: ing.trim(), recipe_id: r.id, plan_day: p.day, recipeTitle: r.title, already, pantry: tracked.label, keep: false })
          continue
        }
        const stocked = findInPantry(ing, pantry)
        list.push({ key, label: ing.trim(), recipe_id: r.id, plan_day: p.day, recipeTitle: r.title, already, pantry: stocked?.label ?? null, keep: !already && !stocked })
      }
    }
    // Pour chaque produit suivi : manque = besoin − stock, arrondi au conditionnement.
    for (const { item, need, base, ok, from } of needs.values()) {
      const stock = toBase(Number(item.quantity), item.unit ?? '')
      if (!ok || !stock) {
        list.filter((x) => x.pantry === item.label).forEach((x) => (x.keep = !x.already))
        continue
      }
      const missing = need - stock.n
      const unitLabel = base === '' ? '' : base
      const fmt = (v: number) => `${Math.round(v * 10) / 10}${unitLabel ? ' ' + unitLabel : ''}`
      if (missing <= 0) {
        list.filter((x) => x.pantry === item.label).forEach((x) => (x.pantry = `${item.label} : ${fmt(stock.n)} en stock, il en faut ${fmt(need)}`))
        continue
      }
      const packBase = item.pack_size ? toBase(Number(item.pack_size), item.unit ?? '')?.n ?? null : null
      const buy = packBase ? Math.ceil(missing / packBase) * packBase : missing
      list.filter((x) => x.pantry === item.label).forEach((x) => (x.pantry = `${item.label} : voir la ligne ajoutée`))
      list.unshift({
        key: ingredientKey(item.label), label: item.label, recipe_id: '', plan_day: '', recipeTitle: from.join(', '),
        already: false, pantry: null, keep: true,
        quantity: buy, unit: unitLabel || null,
        note: `Il en faut ${fmt(need)}, ${fmt(stock.n)} en stock${packBase ? `, vendu par ${fmt(packBase)}` : ''}`,
      })
    }
    setProposals(list)
  }

  const [adding, setAdding] = useState(false)
  async function confirmProposals() {
    if (adding) return // un double clic ajoutait tout deux fois
    setAdding(true)
    try {
      // On relit la liste : un article déjà ajouté pour la même recette et le même jour n'est pas ajouté une 2e fois.
      const current = await listShopping().catch(() => items ?? [])
      const sig = (label: string, recipe: string | null, day: string | null) => `${ingredientKey(label)}|${recipe ?? ''}|${day ?? ''}`
      const existing = new Set(current.filter((x) => !x.checked).map((x) => sig(x.label, x.recipe_id, x.plan_day)))
      const chosen = (proposals ?? []).filter((p) => p.keep).filter((p) => {
        const k = sig(p.label, p.recipe_id || null, p.plan_day || null)
        if (existing.has(k)) return false
        existing.add(k)
        return true
      })
      setItems(current)
      if (chosen.length === 0) { setProposals(null); return }
      await addChosen(chosen)
    } finally {
      setAdding(false)
    }
  }
  async function addChosen(chosen: Proposal[]) {
    const added = await run(() => addShopping(chosen.map(({ label, recipe_id, plan_day, quantity, unit, note }) => ({ label, recipe_id: recipe_id || null, plan_day: plan_day || null, quantity, unit, note })), memory, aisles))
    if (added) {
      setItems((xs) => [...(xs ?? []), ...added])
      setProposals(null)
    }
  }

  async function addManual(e: FormEvent) {
    e.preventDefault()
    // Plusieurs articles d'un coup, séparés par des virgules ou des retours à la ligne.
    const labels = text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean)
    const added = await run(() => addShopping(labels.map((label) => ({ label })), memory, aisles))
    if (added) {
      setItems((xs) => [...(xs ?? []), ...added])
      setText('')
    }
  }

  async function toggle(it: ShoppingItem) {
    setItems((xs) => (xs ?? []).map((x) => (x.id === it.id ? { ...x, checked: !it.checked } : x)))
    await run(() => updateShopping(it.id, { checked: !it.checked }))
  }

  async function setAisle(it: ShoppingItem, aisle: string) {
    setItems((xs) => (xs ?? []).map((x) => (x.id === it.id ? { ...x, aisle } : x)))
    await run(() => updateShopping(it.id, { aisle }))
    // L'appli retient ce choix pour ce produit (et le corrige si le produit change de rayon).
    const m = await run(() => rememberAisle(it.label, aisle))
    if (m) setMemory(m)
  }

  async function patchItem(it: ShoppingItem, patch: Partial<ShoppingItem>) {
    setItems((xs) => (xs ?? []).map((x) => (x.id === it.id ? { ...x, ...patch } : x)))
    await run(() => updateShopping(it.id, patch))
  }

  async function removePhoto(it: ShoppingItem) {
    if (!it.photo_url) return
    await run(() => deletePhoto(it.photo_url!))
    await patchItem(it, { photo_url: null })
  }

  async function remove(ids: string[]) {
    const photos = (items ?? []).filter((x) => ids.includes(x.id) && x.photo_url).map((x) => x.photo_url!)
    await run(() => removeShopping(ids, photos))
    setItems((xs) => (xs ?? []).filter((x) => !ids.includes(x.id)))
  }

  const todo = (items ?? []).filter((i) => !i.checked)
  const done = (items ?? []).filter((i) => i.checked)
  const aisleOf = (i: ShoppingItem) => (i.aisle && aisles.includes(i.aisle) ? i.aisle : OTHER)
  const groups = aisles.map((a) => ({ aisle: a, list: todo.filter((i) => aisleOf(i) === a) }))
    .filter((g) => g.list.length)
  // Doublons (même ingrédient venant de plusieurs recettes) : signalés pour qu'on additionne les quantités.
  const dupCount = useMemo(() => {
    const m = new Map<string, number>()
    todo.forEach((i) => m.set(ingredientKey(i.label), (m.get(ingredientKey(i.label)) ?? 0) + 1))
    return m
  }, [todo])

  function renderItem(it: ShoppingItem) {
    const r = it.recipe_id ? byId.get(it.recipe_id) : null
    const dup = !it.checked && (dupCount.get(ingredientKey(it.label)) ?? 0) > 1
    return (
      <li key={it.id} className={`shop-item ${it.checked ? 'done' : ''} ${open === it.id ? 'open' : ''}`}>
        <label className="shop-check">
          <input type="checkbox" checked={it.checked} onChange={() => toggle(it)} />
          {it.photo_url && <img className="shop-thumb" src={it.photo_url} alt="" />}
          <span className="shop-label">
            {formatQuantity(it) && <strong className="shop-qty">{formatQuantity(it)} </strong>}
            {it.label}{dup && <span className="chip tiny" title="Le même ingrédient apparaît plusieurs fois">×{dupCount.get(ingredientKey(it.label))}</span>}
            {it.note && <span className="shop-note">{it.note}</span>}
          </span>
        </label>
        <button className="icon" onClick={() => setOpen(open === it.id ? null : it.id)} aria-label="Quantité, photo, commentaire" title="Quantité, photo, commentaire">✎</button>
        {r && <Link to={`/recette/${r.id}`} className="shop-from small muted">{r.title}</Link>}
        {!it.checked && (
          <select className="shop-aisle" value={aisleOf(it)} onChange={(e) => setAisle(it, e.target.value)} aria-label="Rayon">
            {aisles.map((a) => <option key={a} value={a}>{`${aisleEmoji(a, emojis)} ${a}`.trim()}</option>)}
          </select>
        )}
        <button className="icon" onClick={() => remove([it.id])} aria-label="Retirer">✕</button>
        {open === it.id && (
          <ShoppingDetails
            item={it}
            onSave={(patch) => patchItem(it, patch)}
            onRemovePhoto={() => removePhoto(it)}
            onClose={() => setOpen(null)}
          />
        )}
      </li>
    )
  }

  const Wrapper = embedded ? 'div' : 'main'
  return (
    <Wrapper className={embedded ? 'shopping embedded' : 'page narrow shopping'}>
      <div className="section-head">
        {embedded ? <h2>🛒 Liste de courses</h2> : <h1>Liste de courses</h1>}
        <button className="btn ghost small" onClick={() => setManage(!manage)}>🏷️ Rayons</button>
      </div>
      {manage && (
        <AisleManager
          aisles={aisles}
          memory={memory}
          emojis={emojis}
          onEmojis={setEmojis}
          onChange={(a, m, renamed) => {
            setAisles(a)
            setMemory(m)
            if (renamed) setItems((xs) => (xs ?? []).map((x) => (x.aisle === renamed.from ? { ...x, aisle: renamed.to } : x)))
          }}
          onError={setError}
        />
      )}
      {error && <p className="error">{error}</p>}

      <form className="shop-add" onSubmit={addManual}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ajouter : lait, pain, 6 œufs…" />
        <button className="btn primary" disabled={!text.trim()}>Ajouter</button>
      </form>

      <details className="card shop-plan" open={!!proposals}>
        <summary>🗓️ Ajouter les ingrédients des repas prévus</summary>
        <div className="shop-range">
          <label>Du<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>au<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
          <button className="btn small" type="button" onClick={prepare}>Voir les ingrédients</button>
        </div>
        {proposals && (proposals.length === 0 ? (
          <p className="muted small">Aucune recette prévue du {formatShort(parseISODate(from))} au {formatShort(parseISODate(to))}.</p>
        ) : (
          <>
            <p className="muted small">Décoche ce que tu as déjà à la maison.</p>
            {/* Un bloc par repas prévu (une recette prévue 2 fois apparaît 2 fois, avec sa date). */}
            {[...new Set(proposals.map((p) => `${p.plan_day}|${p.recipe_id}`))].map((g) => {
              const first = proposals.find((p) => `${p.plan_day}|${p.recipe_id}` === g)!
              return (
                <div key={g} className="proposal-group">
                  <h3>{first.plan_day ? <>{first.recipeTitle} <span className="muted small">· {formatShort(parseISODate(first.plan_day))}</span></> : <>Calculé d’après tes réserves <span className="muted small">· {first.recipeTitle}</span></>}</h3>
                  <ul className="proposals">
                    {proposals.map((p, i) => `${p.plan_day}|${p.recipe_id}` !== g ? null : (
                      <li key={i}>
                        <label className="check">
                          <input type="checkbox" checked={p.keep} onChange={(e) => setProposals((ps) => ps!.map((x, j) => (j === i ? { ...x, keep: e.target.checked } : x)))} />
                          <span>{p.quantity ? <strong>{String(p.quantity).replace('.', ',')}{p.unit ? ` ${p.unit}` : ' ×'} </strong> : null}{p.label}</span>
                          {p.note && <span className="small shop-calc"> · {p.note}</span>}
                          {(p.already || p.pantry) && <span className="muted small">{p.already ? ' · déjà dans la liste' : ''}{p.pantry ? ` · 🫙 ${p.pantry.includes(':') ? p.pantry : 'au placard'}` : ''}</span>}
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
            <div className="row">
              <button className="btn primary small" onClick={confirmProposals} disabled={adding}>
                Ajouter {proposals.filter((p) => p.keep).length} article{proposals.filter((p) => p.keep).length > 1 ? 's' : ''}
              </button>
              <button className="btn ghost small" onClick={() => setProposals(null)}>Annuler</button>
            </div>
          </>
        ))}
      </details>

      {!items ? <p className="muted">Chargement…</p> : todo.length === 0 && done.length === 0 ? (
        <p className="muted">La liste est vide.</p>
      ) : (
        <>
          {groups.map((g) => (
            <section key={g.aisle} className="shop-group">
              <h2><span className="aisle-emoji">{aisleEmoji(g.aisle, emojis)}</span> {g.aisle} <span className="muted small">{g.list.length}</span></h2>
              <ul className="shop-list">{g.list.map(renderItem)}</ul>
            </section>
          ))}
          {done.length > 0 && (
            <section className="shop-group">
              <div className="section-head">
                <h2>Dans le panier <span className="muted small">{done.length}</span></h2>
                <button className="btn ghost small" onClick={() => remove(done.map((d) => d.id))}>Vider le panier</button>
              </div>
              <ul className="shop-list">{done.map(renderItem)}</ul>
            </section>
          )}
        </>
      )}
    </Wrapper>
  )
}
