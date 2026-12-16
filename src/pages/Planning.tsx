import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import MealAdder from '../components/MealAdder'
import {
  addDays, addPlanItem, formatDay, formatShort, listPlan, mondayOf, movePlanItem, parseISODate,
  removePlanItem, SLOT_LABELS, SLOTS, toISODate, type PlanItem, type Slot,
} from '../lib/planning'
import { listRecipes } from '../lib/recipes'
import type { Recipe } from '../lib/types'

export default function Planning() {
  const [params, setParams] = useSearchParams()
  const monday = useMemo(() => mondayOf(params.get('semaine') ? parseISODate(params.get('semaine')!) : new Date()), [params])
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday])
  const from = toISODate(days[0])
  const to = toISODate(days[6])
  const today = toISODate(new Date())

  const [items, setItems] = useState<PlanItem[] | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [adding, setAdding] = useState<string | null>(null) // "AAAA-MM-JJ|slot"
  const [error, setError] = useState('')

  useEffect(() => {
    listRecipes().then(setRecipes).catch(() => {})
  }, [])

  useEffect(() => {
    setItems(null)
    listPlan(from, to).then(setItems).catch((e) => setError(e.message))
  }, [from, to])

  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])

  function goWeek(delta: number) {
    setParams({ semaine: toISODate(addDays(monday, 7 * delta)) })
    setAdding(null)
  }

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setError('')
    try {
      return await action()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function add(day: string, slot: Slot, payload: { recipe_id?: string; note?: string }) {
    const item = await run(() => addPlanItem({ day, slot, ...payload }))
    if (item) setItems((xs) => [...(xs ?? []), item])
    setAdding(null)
  }

  async function remove(id: string) {
    await run(() => removePlanItem(id))
    setItems((xs) => (xs ?? []).filter((x) => x.id !== id))
  }

  async function move(item: PlanItem, target: string) {
    const [day, slot] = target.split('|') as [string, Slot]
    await run(() => movePlanItem(item.id, day, slot))
    setItems((xs) => (xs ?? []).map((x) => (x.id === item.id ? { ...x, day, slot } : x)))
  }

  const slotOptions = days.flatMap((d) => SLOTS.map((s) => ({
    value: `${toISODate(d)}|${s}`,
    label: `${formatDay(d).split(' ')[0]} ${SLOT_LABELS[s].toLowerCase()}`,
  })))

  const isCurrentWeek = toISODate(mondayOf(new Date())) === from

  return (
    <main className="page planning">
      <div className="week-nav">
        <button className="btn small" onClick={() => goWeek(-1)} aria-label="Semaine précédente">◀</button>
        <h1>Semaine du {formatShort(days[0])} au {formatShort(days[6])}</h1>
        <button className="btn small" onClick={() => goWeek(1)} aria-label="Semaine suivante">▶</button>
      </div>
      {!isCurrentWeek && <p className="center"><button className="btn ghost small" onClick={() => setParams({})}>Revenir à cette semaine</button></p>}
      {error && <p className="error">{error}</p>}
      {!items ? <p className="muted">Chargement…</p> : (
        <div className="week">
          {days.map((d) => {
            const iso = toISODate(d)
            return (
              <section key={iso} className={`day card ${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''}`}>
                <h2>{formatDay(d)}</h2>
                {SLOTS.map((slot) => {
                  const key = `${iso}|${slot}`
                  const meals = items.filter((x) => x.day === iso && x.slot === slot)
                  return (
                    <div key={slot} className="slot">
                      <span className="slot-label">{SLOT_LABELS[slot]}</span>
                      <ul>
                        {meals.map((m) => {
                          const r = m.recipe_id ? byId.get(m.recipe_id) : null
                          return (
                            <li key={m.id} className="meal">
                              {r ? <Link to={`/recette/${r.id}`}>{r.title}</Link> : <em>{m.note ?? '…'}</em>}
                              <span className="move" title="Déplacer">⇄
                                <select value={key} aria-label="Déplacer" onChange={(e) => move(m, e.target.value)}>
                                  {slotOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                              </span>
                              <button className="icon" onClick={() => remove(m.id)} aria-label="Retirer">✕</button>
                            </li>
                          )
                        })}
                      </ul>
                      {adding === key ? (
                        <MealAdder
                          recipes={recipes}
                          onPickRecipe={(id) => add(iso, slot, { recipe_id: id })}
                          onNote={(note) => add(iso, slot, { note })}
                          onClose={() => setAdding(null)}
                        />
                      ) : (
                        <button className="add-meal" onClick={() => setAdding(key)}>+ ajouter</button>
                      )}
                    </div>
                  )
                })}
              </section>
            )
          })}
        </div>
      )}
    </main>
  )
}
