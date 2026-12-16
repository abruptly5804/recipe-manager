import { categoryTree, type Category } from '../lib/types'

interface Props {
  categories: Category[]
  value: string | null
  onChange: (id: string | null) => void
  emptyLabel: string
  className?: string
}

// Liste déroulante : chaque catégorie principale (en gras, cliquable), puis ses sous-catégories en retrait.
export default function CategorySelect({ categories, value, onChange, emptyLabel, className }: Props) {
  return (
    <select className={className} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{emptyLabel}</option>
      {categoryTree(categories).flatMap((p) => [
        <option key={p.id} value={p.id} className="opt-parent" style={{ fontWeight: 700 }}>{p.name}</option>,
        ...p.children.map((c) => (
          <option key={c.id} value={c.id} className="opt-child">{'\u00A0\u00A0\u00A0\u00A0'}{c.name}</option>
        )),
      ])}
    </select>
  )
}
