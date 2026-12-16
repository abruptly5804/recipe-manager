import { useEffect, useState, type FormEvent } from 'react'
import { addCategory, deleteCategory, listCategories, listRecipes, renameCategory, saveCategoryOrder } from '../lib/recipes'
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

  // Monter / descendre une catégorie parmi ses voisines, puis enregistrer l'ordre complet.
  function moveCat(siblings: Category[], i: number, dir: -1 | 1) {
    const j = i + dir
    if (j < 0 || j >= siblings.length) return
    const swapped = [...siblings]
    ;[swapped[i], swapped[j]] = [swapped[j], swapped[i]]
    const order = tree.flatMap((p) => {
      const top = siblings === tree ? (swapped[tree.indexOf(p)] as typeof p) : p
      const kids = siblings === p.children ? swapped : top.children
      return [top.id, ...kids.map((c) => c.id)]
    })
    run(() => saveCategoryOrder(order))
  }

  const arrows = (siblings: Category[], i: number) => (
    <span className="order-btns">
      <button className="icon" disabled={i === 0} onClick={() => moveCat(siblings, i, -1)} aria-label="Monter">↑</button>
      <button className="icon" disabled={i === siblings.length - 1} onClick={() => moveCat(siblings, i, 1)} aria-label="Descendre">↓</button>
    </span>
  )

  return (
    <main className="page narrow">
      <h1>Catégories</h1>
      <p className="muted small">Les flèches ↑ ↓ règlent l’ordre d’affichage partout dans l’appli (filtres, fiche recette…), pour vous deux.</p>
      {error && <p className="error">{error}</p>}

      <ul className="cat-tree">
        {tree.map((p, pi) => (
          <li key={p.id}>
            <div className="cat-row">
              {arrows(tree, pi)}
              <strong>{p.name}</strong>
              <span className="muted small">{counts.get(p.id) ?? 0}</span>
              <button className="btn ghost small" onClick={() => rename(p)}>Renommer</button>
              <button className="btn ghost small danger" onClick={() => remove(p, p.children.length)}>Supprimer</button>
            </div>
            {p.children.length > 0 && (
              <ul>
                {p.children.map((c, ci) => (
                  <li key={c.id} className="cat-row">
                    {arrows(p.children, ci)}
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
