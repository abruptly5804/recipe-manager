import { useMemo, useState } from 'react'
import { normalize, type Recipe } from '../lib/types'

interface Props {
  recipes: Recipe[]
  onPickRecipe: (id: string) => void
  onNote: (text: string) => void
  onClose: () => void
}

// Champ unique : on tape, on choisit une recette proposée, ou on garde le texte comme note libre.
export default function MealAdder({ recipes, onPickRecipe, onNote, onClose }: Props) {
  const [text, setText] = useState('')
  const matches = useMemo(() => {
    const q = normalize(text.trim())
    const list = q
      ? recipes.filter((r) => q.split(/\s+/).every((w) => normalize(`${r.title} ${r.tags.join(' ')}`).includes(w)))
      : recipes
    return list.slice(0, 6)
  }, [text, recipes])

  return (
    <div className="meal-adder">
      <div className="adder-row">
      <input
        autoFocus
        placeholder="Recette ou note (restes, resto…)"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
          if (e.key === 'Enter') {
            e.preventDefault()
            if (matches.length === 1 && text.trim()) onPickRecipe(matches[0].id)
            else if (text.trim()) onNote(text.trim())
          }
        }}
      />
      <button type="button" className="icon" onClick={onClose} aria-label="Annuler">✕</button>
      </div>
      <ul className="adder-list">
        {!text.trim() && matches.length > 0 && <li className="adder-hint">💡 Suggestions</li>}
        {matches.map((r) => (
          <li key={r.id}><button type="button" onClick={() => onPickRecipe(r.id)}>{r.title}</button></li>
        ))}
        {text.trim() && (
          <li><button type="button" className="as-note" onClick={() => onNote(text.trim())}>Ajouter « {text.trim()} » comme note</button></li>
        )}
      </ul>
    </div>
  )
}
