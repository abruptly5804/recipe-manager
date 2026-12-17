import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import AddToPlan from '../components/AddToPlan'
import HeroPhoto from '../components/HeroPhoto'
import CookMode from '../components/CookMode'
import YouTubePlayer from '../components/YouTubePlayer'
import { findYouTube } from '../lib/youtube'
import { parseServings, scaleIngredient } from '../lib/cooking'
import { COLORS, listWines, readiness, READINESS, winesFor, type Wine } from '../lib/wine'
import { deleteRecipe, getRecipe, listCategories, listRecipes } from '../lib/recipes'
import { categoryLabel, formatMinutes, normalize, SOURCE_LABELS, type Category, type Recipe } from '../lib/types'

export default function RecipeView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState<Set<number>>(new Set())
  const [cats, setCats] = useState<Category[]>([])
  const [all, setAll] = useState<Recipe[]>([])
  const [wines, setWines] = useState<Wine[]>([])
  const [people, setPeople] = useState<number | null>(null) // portions choisies (recalcule les quantités)
  const [cooking, setCooking] = useState(false)
  useEffect(() => setPeople(parseServings(recipe?.servings ?? null)), [recipe?.id, recipe?.servings])

  useEffect(() => {
    if (id) getRecipe(id).then(setRecipe).catch((e) => setError(e.message))
    setDone(new Set())
  }, [id])

  useEffect(() => {
    listCategories().then(setCats).catch(() => {})
    listRecipes().then(setAll).catch(() => {})
    listWines().then(setWines).catch(() => {})
  }, [])

  async function remove() {
    if (!recipe || !confirm(`Supprimer « ${recipe.title} » ?`)) return
    await deleteRecipe(recipe.id)
    navigate('/recettes')
  }

  if (error) return <main className="page"><p className="error">{error}</p></main>
  if (!recipe) return <main className="page muted">Chargement…</main>

  // Recettes associées : même sous-catégorie, ou sous-catégorie du même nom ailleurs
  // (ex. « Pâtes › Pizza » et « Garnitures › Pizza »).
  const mine = cats.find((c) => c.id === recipe.category_id)
  const sameName = mine?.parent_id
    ? new Set(cats.filter((c) => c.parent_id && normalize(c.name) === normalize(mine.name)).map((c) => c.id))
    : new Set(mine ? [mine.id] : [])
  const related = all.filter((r) => r.id !== recipe.id && r.category_id && sameName.has(r.category_id))
  const groups = new Map<string, Recipe[]>()
  related.forEach((r) => {
    const label = categoryLabel(cats, r.category_id)
    groups.set(label, [...(groups.get(label) ?? []), r])
  })

  const times = [
    recipe.prep_minutes && `Préparation ${formatMinutes(recipe.prep_minutes)}`,
    recipe.cook_minutes && `Cuisson ${formatMinutes(recipe.cook_minutes)}`,
  ].filter(Boolean)
  const base = parseServings(recipe.servings)
  const video = findYouTube(recipe.source_url, recipe.description, recipe.notes)
  const factor = base && people ? people / base : 1
  const ingredients = recipe.ingredients.map((x) => scaleIngredient(x, factor))
  const peopleLabel = people ? `${String(Math.round(people * 10) / 10).replace('.', ',')} personne${people > 1 ? 's' : ''}` : recipe.servings ?? ''

  return (
    <main className="page recipe">
      <HeroPhoto recipe={recipe} onSaved={setRecipe} />
      {recipe.category_id && (
        <Link to={`/recettes?cat=${recipe.category_id}`} className="category-crumb">{categoryLabel(cats, recipe.category_id)}</Link>
      )}
      <div className="recipe-title">
        <h1>{recipe.title}</h1>
        <Link to={`/recette/${recipe.id}/modifier`} className="btn primary small">✎ Modifier</Link>
      </div>
      {recipe.rating && <p className="stars">{'★'.repeat(recipe.rating)}{'☆'.repeat(5 - recipe.rating)}</p>}
      <div className="chips">
        {recipe.tags.map((t) => <Link key={t} to={`/recettes?tag=${encodeURIComponent(t)}`} className="chip">{t}</Link>)}
      </div>
      <div className="recipe-meta">
        {times.length > 0 && <span className="muted">{times.join(' · ')}</span>}
        {base ? (
          <span className="servings" title="Les quantités des ingrédients sont recalculées">
            <button className="icon" onClick={() => setPeople(Math.max(1, (people ?? base) - 1))} aria-label="Une personne de moins">−</button>
            <strong>{peopleLabel}</strong>
            <button className="icon" onClick={() => setPeople((people ?? base) + 1)} aria-label="Une personne de plus">+</button>
            {factor !== 1 && <button className="btn ghost small" onClick={() => setPeople(base)}>↺ {recipe.servings}</button>}
          </span>
        ) : recipe.servings ? <span className="muted">{recipe.servings}</span> : null}
        {recipe.steps.length > 0 && <button className="btn small primary cook-btn" onClick={() => setCooking(true)}>👩‍🍳 Mode cuisine</button>}
      </div>
      {cooking && <CookMode video={video} title={recipe.title} steps={recipe.steps} ingredients={ingredients} servingsLabel={peopleLabel} onClose={() => setCooking(false)} />}
      {recipe.description && <p>{recipe.description}</p>}
      <p className="muted small">
        Source : {SOURCE_LABELS[recipe.source_type]}{recipe.source ? ` · ${recipe.source}` : ''}
        {recipe.source_url && <> · <a href={recipe.source_url} target="_blank" rel="noreferrer">voir l’original</a></>}
      </p>

      {video && (
        <details className="video-box" open>
          <summary>▶ Vidéo de la recette</summary>
          <YouTubePlayer video={video} title={recipe.title} />
        </details>
      )}

      <div className="columns">
        <section>
          <h2>Ingrédients{factor !== 1 && <span className="muted small"> · pour {peopleLabel}</span>}</h2>
          <ul className="ingredients">
            {ingredients.map((ing, i) => (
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

      <AddToPlan recipeId={recipe.id} />

      {groups.size > 0 && (
        <section className="related">
          <h2>Ça va avec</h2>
          {[...groups.entries()].map(([label, rs]) => (
            <div key={label}>
              <p className="muted small">{label}</p>
              <ul>{rs.map((r) => <li key={r.id}><Link to={`/recette/${r.id}`}>{r.title}</Link></li>)}</ul>
            </div>
          ))}
        </section>
      )}

      {winesFor(recipe, cats, wines).length > 0 && (
        <section className="related wine-pairing">
          <h2>🍷 Dans ta cave, avec ce plat</h2>
          <ul>
            {winesFor(recipe, cats, wines).map(({ wine: w, match }) => (
              <li key={w.id}>
                <Link to="/reserves?lieu=cave">{COLORS[w.color].emoji} {w.name}{w.vintage ? ` ${w.vintage}` : ''}</Link>
                <span className="muted small"> · {match.join(', ')} · {READINESS[readiness(w)].toLowerCase()} · {w.quantity} bout.</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions">
        <Link to={`/recette/${recipe.id}/modifier`} className="btn">Modifier</Link>
        <button className="btn danger" onClick={remove}>Supprimer</button>
      </div>
    </main>
  )
}
