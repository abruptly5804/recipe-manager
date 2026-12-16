import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  addPlanItem, formatDay, getPlanningSettings, parseISODate, planForRecipe, SLOT_LABELS, SLOTS, toISODate, type PlanItem, type Slot,
} from '../lib/planning'

// Sur la fiche d'une recette : la prévoir à un repas, et voir quand on l'a faite.
export default function AddToPlan({ recipeId }: { recipeId: string }) {
  const [day, setDay] = useState(toISODate(new Date()))
  const [slot, setSlot] = useState<Slot>('soir')
  const [history, setHistory] = useState<PlanItem[]>([])
  const [message, setMessage] = useState('')
  const [slots, setSlots] = useState<Slot[]>(SLOTS)

  useEffect(() => {
    planForRecipe(recipeId).then(setHistory).catch(() => {})
  }, [recipeId])

  useEffect(() => {
    getPlanningSettings().then((s) => {
      setSlots(s.slots)
      setSlot((cur) => (s.slots.includes(cur) ? cur : s.slots[s.slots.length - 1]))
    })
  }, [])

  async function add() {
    try {
      const item = await addPlanItem({ day, slot, recipe_id: recipeId })
      setHistory((h) => [item, ...h].sort((a, b) => b.day.localeCompare(a.day)))
      setMessage(`Ajoutée : ${formatDay(parseISODate(day))}, ${SLOT_LABELS[slot].toLowerCase()}.`)
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  const today = toISODate(new Date())
  const upcoming = history.filter((h) => h.day >= today).reverse()
  const past = history.filter((h) => h.day < today)

  return (
    <section className="card plan-box">
      <h2>Planning</h2>
      <div className="row">
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <select value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
          {slots.map((s) => <option key={s} value={s}>{SLOT_LABELS[s]}</option>)}
        </select>
        <button className="btn primary" onClick={add} disabled={!day}>Ajouter au planning</button>
      </div>
      {message && <p className="muted small">{message} <Link to="/planning">Voir le planning</Link></p>}
      {upcoming.length > 0 && (
        <p className="small">Prévue : {upcoming.map((h) => `${formatDay(parseISODate(h.day))} (${SLOT_LABELS[h.slot].toLowerCase()})`).join(', ')}</p>
      )}
      {past.length > 0 && (
        <p className="muted small">
          Déjà faite {past.length} fois, la dernière le {formatDay(parseISODate(past[0].day))}.
        </p>
      )}
    </section>
  )
}
