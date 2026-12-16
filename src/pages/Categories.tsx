import { useEffect, useState, type FormEvent } from 'react'
import { addCategory, deleteCategory, listCategories, listRecipes, renameCategory } from '../lib/recipes'
import { categoryTree, type Category } from '../lib/types'

export default function Categories() {
  const [cats, setCats] = useState<Category[]>([])
  const [counts, setCounts] = useState<Map<string, number>>(new Map())
  const [name, setName] = useState('')
  const [parent, setParent] = useState<string>('')
  const [error, setError] = useState('')

  async function load() {
    const [c, r] = await Promise.all([listCategories(), listRecipes()])
    setCats(c)
    const m = new Map<string, number>()
    r.forEach((x) => x.category_id && m.set(x.category_id, (m.get(x.category_id) ?? 0) + 1))
    setCounts(m)
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [])

  async function run(action: () => Promise<unknown>) {
    setError('')
    try {
      await action()
      await load()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  function add(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    run(async () => {
      await addCategory(name, parent || null)
      setName('')
    })
  }

  function rename(c: Category) {
    const n = prompt('Nouveau nom', c.name)
    if (n && n.trim() && n !== c.name) run(() => renameCategory(c.id, n))
  }

  function remove(c: Category, subCount: number) {
    const extra = subCount ? ` et ses ${subCount} sous-catégorie${subCount > 1 ? 's' : ''}` : ''
    if (confirm(`Supprimer « ${c.name} »${extra} ? Les recettes concernées restent, sans catégorie.`)) {
      run(() => deleteCategory(c.id))
    }
  }

  const tree = categoryTree(cats)

  return (
    <main className="page narrow">
      <h1>Catégories</h1>
      {error && <p className="error">{error}</p>}

      <ul className="cat-tree">
        {tree.map((p) => (
          <li key={p.id}>
            <div className="cat-row">
              <strong>{p.name}</strong>
              <span className="muted small">{counts.get(p.id) ?? 0}</span>
              <button className="btn ghost small" onClick={() => rename(p)}>Renommer</button>
              <button className="btn ghost small danger" onClick={() => remove(p, p.children.length)}>Supprimer</button>
            </div>
            {p.children.length > 0 && (
              <ul>
                {p.children.map((c) => (
                  <li key={c.id} className="cat-row">
                    <span>{c.name}</span>
                    <span className="muted small">{counts.get(c.id) ?? 0}</span>
                    <button className="btn ghost small" onClick={() => rename(c)}>Renommer</button>
                    <button className="btn ghost small danger" onClick={() => remove(c, 0)}>Supprimer</button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <form className="card stack" onSubmit={add}>
        <h2>Ajouter une catégorie</h2>
        <label>Nom<input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Burger" /></label>
        <label>Dans
          <select value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">(catégorie principale)</option>
            {tree.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button className="btn primary">Ajouter</button>
      </form>
    </main>
  )
}
