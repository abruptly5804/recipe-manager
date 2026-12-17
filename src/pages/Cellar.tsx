import { useEffect, useMemo, useState, type FormEvent } from 'react'
import TagInput from '../components/TagInput'
import { uploadPhoto } from '../lib/recipes'
import { normalize } from '../lib/types'
import { guessWine } from '../lib/wineGuide'
import {
  COLORS, COMMON_GRAPES, deleteWine, emptyWine, listWines, PAIRINGS, READINESS, readiness, saveWine, setWineQuantity,
  type Readiness, type Wine, type WineColor, type WineDraft,
} from '../lib/wine'

const URGENCY: Readiness[] = ['passe', 'vite', 'apoint', 'inconnu', 'jeune']

// embedded : affichée comme onglet « Cave » des Réserves.
export default function Cellar({ embedded = false }: { embedded?: boolean } = {}) {
  const Wrapper = embedded ? 'div' : 'main'
  const [wines, setWines] = useState<Wine[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<{ id?: string; draft: WineDraft } | null>(null)
  const [q, setQ] = useState('')
  const [color, setColor] = useState<WineColor | ''>('')
  const [pairing, setPairing] = useState('')
  const [showEmpty, setShowEmpty] = useState(false)

  useEffect(() => {
    listWines().then(setWines).catch((e) => setError(e.message))
  }, [])

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setError('')
    try {
      return await action()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!editing || !editing.draft.name.trim()) return
    // Garde et accords laissés vides : on enregistre l'estimation.
    const d = editing.draft
    const g = guessWine(d)
    const draft = {
      ...d,
      drink_from: d.drink_from ?? (d.drink_until ? null : g.drink_from),
      drink_until: d.drink_until ?? (d.drink_from ? null : g.drink_until),
      pairings: d.pairings.length ? d.pairings : g.pairings,
    }
    const w = await run(() => saveWine(draft, editing.id))
    if (w) {
      setWines((xs) => [...(xs ?? []).filter((x) => x.id !== w.id), w])
      setEditing(null)
    }
  }

  async function setQty(w: Wine, quantity: number) {
    const n = Math.max(0, quantity)
    setWines((xs) => (xs ?? []).map((x) => (x.id === w.id ? { ...x, quantity: n } : x)))
    await run(() => setWineQuantity(w.id, n))
  }

  async function remove(w: Wine) {
    if (!confirm(`Supprimer « ${w.name} » de la cave ?`)) return
    await run(() => deleteWine(w.id))
    setWines((xs) => (xs ?? []).filter((x) => x.id !== w.id))
    setEditing(null)
  }

  const grapeSuggestions = useMemo(() => {
    const used = (wines ?? []).flatMap((w) => w.grapes)
    return [...new Set([...used, ...COMMON_GRAPES.map((g) => g.toLowerCase())])]
  }, [wines])

  const list = useMemo(() => {
    const words = normalize(q.trim()).split(/\s+/).filter(Boolean)
    return (wines ?? [])
      .filter((w) => showEmpty || w.quantity > 0)
      .filter((w) => !color || w.color === color)
      .filter((w) => !pairing || w.pairings.includes(pairing))
      .filter((w) => {
        const hay = normalize([w.name, w.producer, w.region, w.appellation, w.location, w.vintage, ...w.grapes].join(' '))
        return words.every((x) => hay.includes(x))
      })
      .sort((a, b) => URGENCY.indexOf(readiness(a)) - URGENCY.indexOf(readiness(b)) || a.name.localeCompare(b.name, 'fr'))
  }, [wines, q, color, pairing, showEmpty])

  // Vins enregistrés sans garde ni accords : on peut tous les estimer d'un coup.
  const unguessed = (wines ?? []).filter((w) => (!w.drink_from && !w.drink_until && w.vintage) || !w.pairings.length)
  async function guessAll() {
    for (const w of unguessed) {
      const g = guessWine(w)
      const draft = {
        ...w,
        drink_from: w.drink_from ?? (w.drink_until ? null : g.drink_from),
        drink_until: w.drink_until ?? (w.drink_from ? null : g.drink_until),
        pairings: w.pairings.length ? w.pairings : g.pairings,
      }
      const saved = await run(() => saveWine(draft, w.id))
      if (saved) setWines((xs) => (xs ?? []).map((x) => (x.id === saved.id ? saved : x)))
    }
  }

  const bottles = (wines ?? []).reduce((n, w) => n + w.quantity, 0)
  const urgent = (wines ?? []).filter((w) => w.quantity > 0 && ['vite', 'passe'].includes(readiness(w))).length

  if (editing) {
    const d = editing.draft
    const set = (p: Partial<WineDraft>) => setEditing({ ...editing, draft: { ...d, ...p } })
    const num = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null)
    return (
      <Wrapper className={embedded ? 'cellar embedded' : 'page narrow cellar'}>
        <h1>{editing.id ? 'Modifier le vin' : 'Ajouter un vin'}</h1>
        {error && <p className="error">{error}</p>}
        <form className="stack" onSubmit={save}>
          <label>Nom / cuvée<input required value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="ex. Les Terrasses" /></label>
          <label>Domaine / château<input value={d.producer ?? ''} onChange={(e) => set({ producer: e.target.value })} /></label>
          <fieldset>
            <legend>Couleur</legend>
            <div className="chips">
              {(Object.keys(COLORS) as WineColor[]).map((c) => (
                <button type="button" key={c} className={`chip ${d.color === c ? 'on' : ''}`} onClick={() => set({ color: c })}>{COLORS[c].emoji} {COLORS[c].label}</button>
              ))}
            </div>
          </fieldset>
          <div className="row3">
            <label>Millésime<input inputMode="numeric" value={d.vintage ?? ''} onChange={(e) => set({ vintage: num(e.target.value) })} placeholder="2020" /></label>
            <label>Bouteilles<input type="number" min={0} value={d.quantity} onChange={(e) => set({ quantity: Math.max(0, Number(e.target.value) || 0) })} /></label>
            <label>Prix (€)<input inputMode="decimal" value={d.price ?? ''} onChange={(e) => set({ price: num(e.target.value) })} /></label>
          </div>
          <div className="row3">
            <label>Région<input value={d.region ?? ''} onChange={(e) => set({ region: e.target.value })} placeholder="Bordeaux" /></label>
            <label className="span2">Appellation<input value={d.appellation ?? ''} onChange={(e) => set({ appellation: e.target.value })} placeholder="Saint-Émilion" /></label>
          </div>
          <label>Cépages</label>
          <TagInput value={d.grapes} suggestions={grapeSuggestions} onChange={(grapes) => set({ grapes })} />
          <div className="row3">
            <label>À boire à partir de<input inputMode="numeric" value={d.drink_from ?? ''} onChange={(e) => set({ drink_from: num(e.target.value) })} placeholder="2025" /></label>
            <label>Jusqu’à<input inputMode="numeric" value={d.drink_until ?? ''} onChange={(e) => set({ drink_until: num(e.target.value) })} placeholder="2032" /></label>
            <label>Emplacement<input value={d.location ?? ''} onChange={(e) => set({ location: e.target.value })} placeholder="Casier B3" /></label>
          </div>
          {(() => {
            const g = guessWine(d)
            const same = g.drink_from === d.drink_from && g.drink_until === d.drink_until && g.pairings.every((p) => d.pairings.includes(p))
            return (
              <div className="wine-guess">
                <span>✨ <strong>Estimation</strong> d’après {g.basis} :{' '}
                  {g.drink_from ? `à boire de ${g.drink_from} à ${g.drink_until}` : 'renseigne le millésime pour la garde'} · {g.pairings.join(', ')}
                </span>
                {!same && <button type="button" className="btn small" onClick={() => set({
                  drink_from: g.drink_from ?? d.drink_from, drink_until: g.drink_until ?? d.drink_until,
                  pairings: [...new Set([...d.pairings, ...g.pairings])],
                })}>Appliquer</button>}
              </div>
            )
          })()}
          <p className="muted small">Si tu laisses la garde ou les accords vides, l’estimation est enregistrée automatiquement. Pour une info exacte, l’étiquette ou le site du domaine font foi.</p>
          <p className="muted small" hidden>La garde figure souvent sur l’étiquette ou le site du domaine. Sinon, compte en général 2 à 5 ans pour un rouge léger, 5 à 15 ans pour un grand rouge, 1 à 3 ans pour la plupart des blancs et rosés.</p>
          <fieldset>
            <legend>Se marie avec</legend>
            <div className="chips">
              {PAIRINGS.map((p) => {
                const on = d.pairings.includes(p.label)
                return <button type="button" key={p.label} className={`chip ${on ? 'on' : ''}`}
                  onClick={() => set({ pairings: on ? d.pairings.filter((x) => x !== p.label) : [...d.pairings, p.label] })}>{p.label}</button>
              })}
            </div>
          </fieldset>
          <label>Note
            <div className="stars-input">
              {[1, 2, 3, 4, 5].map((n) => (
                <button type="button" key={n} onClick={() => set({ rating: d.rating === n ? null : n })} className={d.rating && n <= d.rating ? 'on' : ''}>★</button>
              ))}
            </div>
          </label>
          <label>Commentaires<textarea rows={3} value={d.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Dégustation, occasion, où l’acheter…" /></label>
          <div className="wine-photo">
            {d.photo_url && <img src={d.photo_url} alt="Étiquette" />}
            <label className="btn small">📷 {d.photo_url ? 'Changer la photo' : 'Photo de l’étiquette'}
              <input type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                const url = await run(() => uploadPhoto(f, 'vins/'))
                if (url) set({ photo_url: url })
              }} />
            </label>
          </div>
          <div className="actions">
            <button className="btn primary">Enregistrer</button>
            <button type="button" className="btn" onClick={() => setEditing(null)}>Annuler</button>
            {editing.id && <button type="button" className="btn danger" onClick={() => remove(wines!.find((w) => w.id === editing.id)!)}>Supprimer</button>}
          </div>
        </form>
      </Wrapper>
    )
  }

  return (
    <Wrapper className={embedded ? 'cellar embedded' : 'page cellar'}>
      <div className="section-head">
        {embedded ? <h2>🍷 Cave à vin</h2> : <h1>Cave à vin</h1>}
        <button className="btn primary small" onClick={() => setEditing({ draft: { ...emptyWine } })}>+ Vin</button>
      </div>
      <p className="muted small">
        {bottles} bouteille{bottles > 1 ? 's' : ''} · {(wines ?? []).filter((w) => w.quantity > 0).length} vins
        {urgent > 0 && <> · <span className="warn">{urgent} à boire en priorité</span></>}
      </p>
      {error && <p className="error">{error}</p>}
      {unguessed.length > 0 && (
        <p className="wine-guess"><span>✨ {unguessed.length} vin{unguessed.length > 1 ? 's' : ''} sans garde ou sans accords.</span>
          <button className="btn small" onClick={guessAll}>Estimer</button></p>
      )}

      <input type="search" className="search" placeholder="Rechercher : nom, domaine, région, cépage, millésime…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips scroll">
        <button className={`chip ${!color ? 'on' : ''}`} onClick={() => setColor('')}>Toutes</button>
        {(Object.keys(COLORS) as WineColor[]).map((c) => (
          <button key={c} className={`chip ${color === c ? 'on' : ''}`} onClick={() => setColor(color === c ? '' : c)}>{COLORS[c].emoji} {COLORS[c].label}</button>
        ))}
      </div>
      <div className="filters row">
        <select value={pairing} onChange={(e) => setPairing(e.target.value)}>
          <option value="">Avec quel plat ? (tous)</option>
          {PAIRINGS.map((p) => <option key={p.label}>{p.label}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} /> Bouteilles bues</label>
      </div>

      {!wines ? <p className="muted">Chargement…</p> : list.length === 0 ? (
        <div className="card empty">
          <p>{wines.length ? 'Aucun vin ne correspond.' : 'La cave est vide pour l’instant.'}</p>
          {!wines.length && <button className="btn primary" onClick={() => setEditing({ draft: { ...emptyWine } })}>Ajouter un premier vin</button>}
        </div>
      ) : (
        <ul className="wine-list">
          {list.map((w) => {
            const r = readiness(w)
            return (
              <li key={w.id} className={`wine card c-${w.color} ${w.quantity === 0 ? 'empty' : ''}`}>
                {w.photo_url ? <img className="wine-thumb" src={w.photo_url} alt="" /> : <div className="wine-thumb noimg">{COLORS[w.color].emoji}</div>}
                <div className="wine-body" onClick={() => setEditing({ id: w.id, draft: { ...w } })}>
                  <strong>{w.name}{w.vintage ? ` ${w.vintage}` : ''}</strong>
                  <span className="small">{[w.producer, w.appellation || w.region].filter(Boolean).join(' · ')}</span>
                  {w.grapes.length > 0 && <span className="small muted">{w.grapes.join(', ')}</span>}
                  <span className="small">
                    <span className={`ready r-${r}`}>{READINESS[r]}</span>
                    {(w.drink_from || w.drink_until) && <span className="muted"> · {w.drink_from ?? '…'}–{w.drink_until ?? '…'}</span>}
                    {w.rating && <span className="stars"> {'★'.repeat(w.rating)}</span>}
                  </span>
                  {w.pairings.length > 0 && <div className="chips">{w.pairings.map((p) => <span key={p} className="chip tiny">{p}</span>)}</div>}
                </div>
                <div className="wine-qty">
                  <button className="icon" onClick={() => setQty(w, w.quantity + 1)} aria-label="Une bouteille de plus">+</button>
                  <strong>{w.quantity}</strong>
                  <button className="icon" onClick={() => setQty(w, w.quantity - 1)} disabled={!w.quantity} aria-label="Bouteille bue" title="Bouteille bue">🍷−</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Wrapper>
  )
}
