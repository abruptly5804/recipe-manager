import { useState, type FormEvent } from 'react'
import { OTHER, renameAisleOnItems, saveAisleMemory, saveAisles, type AisleMemory } from '../lib/shopping'

interface Props {
  aisles: string[]
  memory: AisleMemory
  onChange: (aisles: string[], memory: AisleMemory, renamed?: { from: string; to: string }) => void
  onError: (msg: string) => void
}

// Rayons du magasin : ajout, renommage, suppression et ordre (celui du parcours en magasin). Partagés à deux.
export default function AisleManager({ aisles, memory, onChange, onError }: Props) {
  const [name, setName] = useState('')
  const own = aisles.filter((a) => a !== OTHER)

  async function save(list: string[], mem = memory, renamed?: { from: string; to: string }) {
    try {
      await saveAisles(list)
      if (mem !== memory) await saveAisleMemory(mem)
      if (renamed) await renameAisleOnItems(renamed.from, renamed.to)
      onChange([...list, OTHER], mem, renamed)
    } catch (e) {
      onError((e as Error).message)
    }
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= own.length) return
    const l = [...own]
    ;[l[i], l[j]] = [l[j], l[i]]
    save(l)
  }

  function add(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || aisles.some((a) => a.toLowerCase() === n.toLowerCase())) return
    save([...own, n])
    setName('')
  }

  function rename(a: string) {
    const n = prompt('Nouveau nom du rayon', a)?.trim()
    if (!n || n === a || aisles.includes(n)) return
    const mem = Object.fromEntries(Object.entries(memory).map(([k, v]) => [k, v === a ? n : v]))
    save(own.map((x) => (x === a ? n : x)), mem, { from: a, to: n })
  }

  function remove(a: string) {
    if (!confirm(`Supprimer le rayon « ${a} » ? Ses articles passeront dans « ${OTHER} ».`)) return
    const mem = Object.fromEntries(Object.entries(memory).filter(([, v]) => v !== a))
    save(own.filter((x) => x !== a), mem, { from: a, to: OTHER })
  }

  const remembered = (a: string) => Object.values(memory).filter((v) => v === a).length

  return (
    <section className="card aisle-manager">
      <p className="muted small">Range les rayons dans l’ordre de ton magasin. Quand tu changes le rayon d’un article, l’appli s’en souvient pour la prochaine fois.</p>
      <ul className="aisle-list">
        {own.map((a, i) => (
          <li key={a}>
            <span className="order-btns">
              <button className="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter">↑</button>
              <button className="icon" disabled={i === own.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">↓</button>
            </span>
            <span className="aisle-name">{a}</span>
            {remembered(a) > 0 && <span className="muted small" title="Produits mémorisés dans ce rayon">{remembered(a)} mémorisé{remembered(a) > 1 ? 's' : ''}</span>}
            <button className="btn ghost small" onClick={() => rename(a)}>Renommer</button>
            <button className="icon" onClick={() => remove(a)} aria-label="Supprimer">✕</button>
          </li>
        ))}
        <li className="muted"><span className="aisle-name">{OTHER} (toujours en dernier)</span></li>
      </ul>
      <form className="shop-add" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouveau rayon, ex. Puériculture" />
        <button className="btn small" disabled={!name.trim()}>Ajouter</button>
      </form>
    </section>
  )
}
