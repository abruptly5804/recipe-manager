import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import MealAdder from '../components/MealAdder'
import {
  addDays, addMonths, addPlanItem, daysInMonth, DEFAULT_SETTINGS, formatCard, formatMonth, formatRow, formatShort,
  getPlanningSettings, getRemovedLeftovers, isLeftoverSlot, removeLeftover, listPlan, movePlanItem, parseISODate, periodStart, removePlanItem, savePlanningSettings,
  SLOT_LABELS, SLOTS, toISODate, WEEKDAYS, type PlanItem, type PlanningSettings, type Slot,
} from '../lib/planning'
import { listCategories, listRecipes } from '../lib/recipes'
import { normalize, type Category, type Recipe } from '../lib/types'

// Une pâte (catégorie « Pâtes » ou une de ses sous-catégories, ou tag « pâte ») n'est pas proposée au planning.
function isDough(r: Recipe, cats: Category[]): boolean {
  if (r.tags.some((t) => normalize(t) === 'pate')) return true
  const byId = new Map(cats.map((c) => [c.id, c]))
  let c = r.category_id ? byId.get(r.category_id) : undefined
  for (let i = 0; c && i < 10; i++) {
    if (normalize(c.name) === 'pates') return true
    c = c.parent_id ? byId.get(c.parent_id) : undefined
  }
  return false
}

export default function Planning() {
  const [params, setParams] = useSearchParams()
  const [settings, setSettings] = useState<PlanningSettings | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const cfg = settings ?? DEFAULT_SETTINGS
  const monthly = cfg.view === 'mois'

  // Début de la période : date dans l'adresse, sinon période qui contient aujourd'hui.
  const start = useMemo(() => {
    const p = params.get('debut')
    const base = p ? parseISODate(p) : new Date()
    return monthly ? new Date(base.getFullYear(), base.getMonth(), 1) : p ? base : periodStart(base, cfg.startDay)
  }, [params, cfg.startDay, monthly])
  const days = useMemo(
    () => (monthly ? daysInMonth(start) : Array.from({ length: cfg.days }, (_, i) => addDays(start, i))),
    [start, cfg.days, monthly],
  )
  const from = toISODate(days[0])
  const to = toISODate(days[days.length - 1])
  const today = toISODate(new Date())

  const [items, setItems] = useState<PlanItem[] | null>(null)
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [removedLeftovers, setRemovedLeftovers] = useState<string[]>([])
  const [adding, setAdding] = useState<string | null>(null) // "AAAA-MM-JJ|slot"
  const [error, setError] = useState('')

  useEffect(() => {
    listRecipes().then(setRecipes).catch(() => {})
    listCategories().then(setCategories).catch(() => {})
    getRemovedLeftovers().then(setRemovedLeftovers).catch(() => {})
    getPlanningSettings().then(setSettings)
  }, [])

  useEffect(() => {
    if (!settings) return
    setItems(null)
    listPlan(from, to).then(setItems).catch((e) => setError(e.message))
  }, [from, to, settings])

  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes])
  const plannable = useMemo(() => recipes.filter((r) => !isDough(r, categories)), [recipes, categories])
  // « Restes » : repas par défaut des midis de semaine, retirable avec ✕ (rien n'est ajouté au planning).
  const leftovers = (d: Date, slot: Slot) => {
    const iso = toISODate(d)
    if (!cfg.weekdayLeftovers || !isLeftoverSlot(d, slot) || removedLeftovers.includes(iso)) return null
    return (
      <div className="meal">
        <em>Restes</em>
        <button className="icon" onClick={async () => {
          const list = await run(() => removeLeftover(iso))
          if (list) setRemovedLeftovers(list)
        }} aria-label="Retirer">✕</button>
      </div>
    )
  }

  // Colonnes : repas choisis, plus ceux qui contiennent déjà quelque chose sur la période.
  const columns = SLOTS.filter((s) => cfg.slots.includes(s) || items?.some((x) => x.slot === s))

  function goPeriod(delta: number) {
    const next = monthly ? addMonths(start, delta) : addDays(start, cfg.days * delta)
    setParams({ debut: toISODate(next) })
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
    setParams({})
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

  const slotOptions = days.flatMap((d) => columns.map((s) => ({
    value: `${toISODate(d)}|${s}`,
    label: `${formatRow(d)} – ${SLOT_LABELS[s].toLowerCase()}`,
  })))

  function renderMeal(m: PlanItem, key: string) {
    const r = m.recipe_id ? byId.get(m.recipe_id) : null
    return (
      <div key={m.id} className="meal">
        {r ? <Link to={`/recette/${r.id}`}>{r.title}</Link> : <em>{m.note ?? '…'}</em>}
        <span className="move" title="Déplacer">⇄
          <select value={key} aria-label="Déplacer" onChange={(e) => move(m, e.target.value)}>
            {slotOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </span>
        <button className="icon" onClick={() => remove(m.id)} aria-label="Retirer">✕</button>
      </div>
    )
  }

  function renderAdder(iso: string, slot: Slot) {
    return (
      <MealAdder
        recipes={plannable}
        onPickRecipe={(id) => add(iso, slot, { recipe_id: id })}
        onNote={(note) => add(iso, slot, { note })}
        onClose={() => setAdding(null)}
      />
    )
  }

  const isCurrent = from <= today && today <= to
  const title = monthly
    ? formatMonth(start)
    : cfg.days === 1 ? formatShort(days[0]) : `Du ${formatShort(days[0])} au ${formatShort(days[days.length - 1])}`

  return (
    <main className="page planning">
      <div className="week-nav">
        <button className="btn small" onClick={() => goPeriod(-1)} aria-label="Période précédente">◀</button>
        <h1>{title}</h1>
        <button className="btn small" onClick={() => goPeriod(1)} aria-label="Période suivante">▶</button>
      </div>
      <div className="plan-toolbar">
        <div className="segmented" role="group" aria-label="Affichage">
          <button className={!monthly ? 'on' : ''} onClick={() => updateSettings({ ...cfg, view: 'semaine' })}>Semaine</button>
          <button className={monthly ? 'on' : ''} onClick={() => updateSettings({ ...cfg, view: 'mois' })}>Mois</button>
        </div>
        <div className="segmented" role="group" aria-label="Présentation">
          <button className={cfg.layout === 'tableau' ? 'on' : ''} onClick={() => updateSettings({ ...cfg, layout: 'tableau' })}>Tableau</button>
          <button className={cfg.layout === 'cartes' ? 'on' : ''} onClick={() => updateSettings({ ...cfg, layout: 'cartes' })}>Cartes</button>
        </div>
        {!isCurrent && <button className="btn ghost small" onClick={() => setParams({})}>Aujourd’hui</button>}
        <button className="btn ghost small" onClick={() => setShowSettings(!showSettings)}>⚙️ Réglages</button>
      </div>

      {showSettings && settings && (
        <section className="card stack settings">
          {!monthly && (
            <>
              <label>Semaine qui commence le
                <select value={cfg.startDay} onChange={(e) => updateSettings({ ...cfg, startDay: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}
                </select>
              </label>
              <label>Nombre de jours affichés
                <select value={cfg.days} onChange={(e) => updateSettings({ ...cfg, days: Number(e.target.value) })}>
                  {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} jour{n > 1 ? 's' : ''}</option>)}
                </select>
              </label>
            </>
          )}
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
          <label className="check">
            <input type="checkbox" checked={cfg.weekdayLeftovers} onChange={(e) => updateSettings({ ...cfg, weekdayLeftovers: e.target.checked })} />
            « Restes » par défaut les midis du lundi au vendredi
          </label>
          <p className="muted small">Ces réglages ne concernent que ton compte.</p>
        </section>
      )}

      {error && <p className="error">{error}</p>}
      {!items ? <p className="muted">Chargement…</p> : cfg.layout === 'cartes' ? (
        <div className="week" style={{ ['--cols' as string]: monthly ? 7 : Math.min(cfg.days, 7) }}>
          {days.map((d) => {
            const iso = toISODate(d)
            return (
              <section key={iso} className={`day card ${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''}`}>
                <h2 title={formatCard(d)}><span className="day-name">{d.toLocaleDateString('fr-FR', { weekday: 'long' })}</span><span className="day-date">{d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span></h2>
                {columns.map((slot) => {
                  const key = `${iso}|${slot}`
                  const meals = items.filter((x) => x.day === iso && x.slot === slot)
                  return (
                    <div key={slot} className="slot">
                      <span className="slot-label">{SLOT_LABELS[slot]}</span>
                      {leftovers(d, slot)}
                      {meals.map((m) => renderMeal(m, key))}
                      {adding === key
                        ? renderAdder(iso, slot)
                        : <button className="add-meal" onClick={() => setAdding(key)}>+ ajouter</button>}
                    </div>
                  )
                })}
              </section>
            )
          })}
        </div>
      ) : (
        <div className="plan-table-wrap">
          <table className="plan-table">
            <thead>
              <tr>
                <th className="col-day">Jour</th>
                {columns.map((s) => <th key={s}>{SLOT_LABELS[s]}</th>)}
              </tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const iso = toISODate(d)
                const addingHere = adding?.startsWith(iso + '|')
                const weekStart = monthly && d.getDay() === 1 && d.getDate() !== 1
                return (
                  <Fragment key={iso}>
                    <tr className={`${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''} ${weekStart ? 'week-start' : ''} ${d.getDay() === 0 || d.getDay() === 6 ? 'weekend' : ''}`}>
                      <th scope="row" className="col-day">{formatRow(d)}</th>
                      {columns.map((slot) => {
                        const key = `${iso}|${slot}`
                        const meals = items.filter((x) => x.day === iso && x.slot === slot)
                        return (
                          <td key={slot} className={adding === key ? 'active' : ''}>
                            {leftovers(d, slot)}
                            {meals.map((m) => renderMeal(m, key))}
                            <button className="add-meal" onClick={() => setAdding(adding === key ? null : key)} aria-label={`Ajouter au ${SLOT_LABELS[slot].toLowerCase()}`}>+</button>
                          </td>
                        )
                      })}
                    </tr>
                    {addingHere && (
                      <tr className="adder-row">
                        <td colSpan={columns.length + 1}>
                          <p className="small muted">{formatRow(d)} – {SLOT_LABELS[adding!.split('|')[1] as Slot]}</p>
                          {renderAdder(iso, adding!.split('|')[1] as Slot)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
