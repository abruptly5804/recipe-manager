import { categoryTree, type Category } from '../lib/types'

interface Props {
  categories: Category[]
  value: string | null
  onChange: (id: string | null) => void
  emptyLabel: string
  className?: string
}

// Liste déroulante groupée : chaque catégorie principale, puis ses sous-catégories.
export default function CategorySelect({ categories, value, onChange, emptyLabel, className }: Props) {
  return (
    <select className={className} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{emptyLabel}</option>
      {categoryTree(categories).map((p) =>
        p.children.length === 0 ? (
          <option key={p.id} value={p.id}>{p.name}</option>
        ) : (
          <optgroup key={p.id} label={p.name}>
            <option value={p.id}>{p.name} (toutes)</option>
            {p.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </optgroup>
        ),
      )}
    </select>
  )
}
