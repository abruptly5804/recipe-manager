import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { savePhotoPosition } from '../lib/recipes'
import type { Recipe } from '../lib/types'

const DESKTOP = '(min-width: 761px)'
const parse = (p: string | null) => {
  const m = /^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(p ?? '')
  return m ? { x: +m[1], y: +m[2] } : { x: 50, y: 50 }
}

// Photo en bandeau ; « Recadrer » permet de la faire glisser. Le cadrage est enregistré
// séparément pour le téléphone et pour l'ordinateur (selon l'écran utilisé au moment du réglage).
export default function HeroPhoto({ recipe, onSaved }: { recipe: Recipe; onSaved: (r: Recipe) => void }) {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches)
  const [editing, setEditing] = useState(false)
  const [pos, setPos] = useState(parse(null))
  const drag = useRef<{ x: number; y: number; start: { x: number; y: number } } | null>(null)
  const img = useRef<HTMLImageElement>(null)
  const field = desktop ? 'photo_pos_desktop' : 'photo_pos_mobile'

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP)
    const on = () => setDesktop(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  useEffect(() => { if (!editing) setPos(parse(recipe[field])) }, [recipe, field, editing])

  function down(e: PointerEvent) {
    if (!editing) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, start: pos }
  }
  function move(e: PointerEvent) {
    const d = drag.current
    const el = img.current
    if (!d || !el || !el.naturalWidth) return
    // Partie de l'image cachée par le recadrage, dans chaque sens : c'est elle qu'on fait défiler.
    const scale = Math.max(el.clientWidth / el.naturalWidth, el.clientHeight / el.naturalHeight)
    const hiddenX = el.naturalWidth * scale - el.clientWidth
    const hiddenY = el.naturalHeight * scale - el.clientHeight
    const clamp = (v: number) => Math.max(0, Math.min(100, v))
    setPos({
      x: hiddenX > 1 ? clamp(d.start.x - ((e.clientX - d.x) / hiddenX) * 100) : 50,
      y: hiddenY > 1 ? clamp(d.start.y - ((e.clientY - d.y) / hiddenY) * 100) : 50,
    })
  }
  async function save() {
    const value = `${Math.round(pos.x)}% ${Math.round(pos.y)}%`
    await savePhotoPosition(recipe.id, field, value)
    onSaved({ ...recipe, [field]: value })
    setEditing(false)
  }

  if (!recipe.photo_url) return null
  return (
    <div className={`hero-box ${editing ? 'editing' : ''}`}>
      <img
        ref={img}
        className="hero"
        src={recipe.photo_url}
        alt=""
        draggable={false}
        style={{ objectPosition: `${pos.x}% ${pos.y}%` }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
      />
      {editing ? (
        <div className="hero-tools">
          <span>Fais glisser la photo · cadrage {desktop ? 'ordinateur' : 'téléphone'}</span>
          <button className="btn primary small" onClick={save}>Enregistrer</button>
          <button className="btn small" onClick={() => setEditing(false)}>Annuler</button>
        </div>
      ) : (
        <button className="btn small hero-edit" onClick={() => setEditing(true)}>✥ Recadrer</button>
      )}
    </div>
  )
}
