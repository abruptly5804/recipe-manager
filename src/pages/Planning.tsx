import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import MealAdder from '../components/MealAdder'
import {
  addDays, addPlanItem, DEFAULT_SETTINGS, formatDay, formatShort, getPlanningSettings, listPlan, movePlanItem,
  parseISODate, periodStart, removePlanItem, savePlanningSettings, SLOT_LABELS, SLOTS, toISODate, WEEKDAYS,
  type PlanItem, type PlanningSettings, type Slot,
} from '../lib/planning'
import { listRecipes } from '../lib/recipes'
import type { Recipe } from '../lib/types'

export default function Planning() {
  const [params, setParams] = useSearchParams()
  const [settings, setSettings] = useState<PlanningSettings | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const cfg = settings ?? DEFAULT_SETTINGS

  // Sans date dans l'adresse, la période commence au dernier « jour de début » passé.
  const start = useMemo(() => {
    const p = params.get('debut')
    return p ? parseISODate(p) : periodStart(new Date(), cfg.startDay)
  }, [params, cfg.startDay])
  const days = useMemo(() => Array.from({ length: cfg.days }, (_, i) => addDays(start, i)), [start, cfg.days])
  const from = toISODate(days[0])
  const to = toISODate(days[days.length - 1])
  const today = toISODate(new Date())

  const [items, setItems] = useState<PlanItem[] | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [adding, setAdding] = useState<string | null>(null) // "AAAA-MM-JJ|slot"
  const [error, setError] = useState('')

  useEffect(() => {
    listRecipes().then(setRecipes).catch(() => {})
    getPlanningSettings().then(setSettings)
  }, [])

  useEffect(() => {
    if (!settings) return
    setItems(null)
    listPlan(from, to).then(setItems).catch((e) => setError(e.message))
  }, [from, to, settings])

  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])

  function goPeriod(delta: number) {
    setParams({ debut: toISODate(addDays(start, cfg.days * delta)) })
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

  async function updateSettings(next: PlanningSettings) {
    setSettings(next)
    setParams({}) // revient à la période courante avec le nouveau découpage
    await run(() => savePlanningSettings(next))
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

  const slotOptions = days.flatMap((d) => cfg.slots.map((s) => ({
    value: `${toISODate(d)}|${s}`,
    label: `${formatDay(d).split(' ')[0]} ${SLOT_LABELS[s].toLowerCase()}`,
  })))

  const isCurrent = from <= today && today <= to

  return (
    <main className="page planning">
      <div className="week-nav">
        <button className="btn small" onClick={() => goPeriod(-1)} aria-label="Période précédente">◀</button>
        <h1>{cfg.days === 1 ? formatDay(days[0]) : `Du ${formatShort(days[0])} au ${formatShort(days[days.length - 1])}`}</h1>
        <button className="btn small" onClick={() => goPeriod(1)} aria-label="Période suivante">▶</button>
      </div>
      <p className="center">
        {!isCurrent && <button className="btn ghost small" onClick={() => setParams({})}>Revenir à aujourd’hui</button>}
        <button className="btn ghost small" onClick={() => setShowSettings(!showSettings)}>⚙️ Réglages</button>
      </p>

      {showSettings && settings && (
        <section className="card stack settings">
          <label>Commencer le
            <select value={cfg.startDay} onChange={(e) => updateSettings({ ...cfg, startDay: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}
            </select>
          </label>
          <label>Nombre de jours affichés
            <select value={cfg.days} onChange={(e) => updateSettings({ ...cfg, days: Number(e.target.value) })}>
              {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} jour{n > 1 ? 's' : ''}</option>)}
            </select>
          </label>
          <fieldset>
            <legend>Repas affichés</legend>
            <div className="checks">
              {SLOTS.map((s) => (
                <label key={s} className="check">
                  <input
                    type="checkbox"
                    checked={cfg.slots.includes(s)}
                    disabled={cfg.slots.length === 1 && cfg.slots.includes(s)}
                    onChange={(e) => updateSettings({
                      ...cfg,
                      slots: SLOTS.filter((x) => (x === s ? e.target.checked : cfg.slots.includes(x))),
                    })}
                  />
                  {SLOT_LABELS[s]}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="muted small">Ces réglages sont communs à vos deux comptes.</p>
        </section>
      )}

      {error && <p className="error">{error}</p>}
      {!items ? <p className="muted">Chargement…</p> : (
        <div className="week" style={{ ['--cols' as string]: Math.min(cfg.days, 7) }}>
          {days.map((d) => {
            const iso = toISODate(d)
            // Un repas masqué dans les réglages reste visible s'il contient déjà quelque chose.
            const visibleSlots = SLOTS.filter((s) => cfg.slots.includes(s) || items.some((x) => x.day === iso && x.slot === s))
            return (
              <section key={iso} className={`day card ${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''}`}>
                <h2>{formatDay(d)}</h2>
                {visibleSlots.map((slot) => {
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
                                  {!slotOptions.some((o) => o.value === key) && <option value={key}>(actuel)</option>}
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
