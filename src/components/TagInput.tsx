import { useState } from 'react'

interface Props {
  value: string[]
  suggestions: string[]
  onChange: (tags: string[]) => void
}

export default function TagInput({ value, suggestions, onChange }: Props) {
  const [text, setText] = useState('')

  function add(tag: string) {
    const t = tag.trim().toLowerCase()
    if (t && !value.includes(t)) onChange([...value, t])
    setText('')
  }

  const remaining = suggestions.filter((s) => !value.includes(s) && s.includes(text.trim().toLowerCase()))

  return (
    <div className="tag-input">
      <div className="chips">
        {value.map((t) => (
          <button type="button" key={t} className="chip on" onClick={() => onChange(value.filter((v) => v !== t))}>
            {t} ✕
          </button>
        ))}
      </div>
      <input
        placeholder="Ajouter un tag puis Entrée"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            add(text)
          }
        }}
      />
      <div className="chips">
        {remaining.slice(0, 16).map((s) => (
          <button type="button" key={s} className="chip" onClick={() => add(s)}>+ {s}</button>
        ))}
      </div>
    </div>
  )
}
