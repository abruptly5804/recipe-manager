import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteRecipe, getRecipe } from '../lib/recipes'
import { formatMinutes, SOURCE_LABELS, type Recipe } from '../lib/types'

export default function RecipeView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (id) getRecipe(id).then(setRecipe).catch((e) => setError(e.message))
  }, [id])

  async function remove() {
    if (!recipe || !confirm(`Supprimer « ${recipe.title} » ?`)) return
    await deleteRecipe(recipe.id)
    navigate('/')
  }

  if (error) return <main className="page"><p className="error">{error}</p></main>
  if (!recipe) return <main className="page muted">Chargement…</main>

  const times = [
    recipe.prep_minutes && `Préparation ${formatMinutes(recipe.prep_minutes)}`,
    recipe.cook_minutes && `Cuisson ${formatMinutes(recipe.cook_minutes)}`,
    recipe.servings && recipe.servings,
  ].filter(Boolean)

  return (
    <main className="page recipe">
      {recipe.photo_url && <img className="hero" src={recipe.photo_url} alt="" />}
      <h1>{recipe.title}</h1>
      {recipe.rating && <p className="stars">{'★'.repeat(recipe.rating)}{'☆'.repeat(5 - recipe.rating)}</p>}
      <div className="chips">
        {recipe.tags.map((t) => <Link key={t} to={`/?tag=${encodeURIComponent(t)}`} className="chip">{t}</Link>)}
      </div>
      {times.length > 0 && <p className="muted">{times.join(' · ')}</p>}
      {recipe.description && <p>{recipe.description}</p>}
      <p className="muted small">
        Source : {SOURCE_LABELS[recipe.source_type]}{recipe.source ? ` · ${recipe.source}` : ''}
        {recipe.source_url && <> · <a href={recipe.source_url} target="_blank" rel="noreferrer">voir l’original</a></>}
      </p>

      <div className="columns">
        <section>
          <h2>Ingrédients</h2>
          <ul className="ingredients">
            {recipe.ingredients.map((ing, i) => (
              <li key={i}>
                <label className={done.has(i) ? 'checked' : ''}>
                  <input type="checkbox" checked={done.has(i)} onChange={() => {
                    const n = new Set(done)
                    if (n.has(i)) n.delete(i)
                    else n.add(i)
                    setDone(n)
                  }} />
                  {ing}
                </label>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2>Étapes</h2>
          <ol className="steps">{recipe.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </section>
      </div>

      {recipe.notes && (
        <section className="card notes">
          <h2>Nos notes</h2>
          <p>{recipe.notes}</p>
        </section>
      )}

      <div className="actions">
        <Link to={`/recette/${recipe.id}/modifier`} className="btn primary">Modifier</Link>
        <button className="btn danger" onClick={remove}>Supprimer</button>
      </div>
    </main>
  )
}
