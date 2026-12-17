import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Link } from 'react-router-dom'
import CategorySelect from '../components/CategorySelect'
import TagInput from '../components/TagInput'
import { getRecipe, importFromPhoto, importFromUrl, listCategories, listRecipes, saveRecipe, uploadPhoto } from '../lib/recipes'
import { findYouTube } from '../lib/youtube'
import { DEFAULT_TAGS, emptyDraft, SOURCE_LABELS, type Category, type RecipeDraft, type SourceType } from '../lib/types'

const lines = (s: string) => s.split('\n')

export default function RecipeEdit() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<RecipeDraft>(emptyDraft)
  const [ingredientsText, setIngredientsText] = useState('')
  const [stepsText, setStepsText] = useState('')
  const [knownTags, setKnownTags] = useState<string[]>(DEFAULT_TAGS)
  const [importUrl, setImportUrl] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [cats, setCats] = useState<Category[]>([])

  useEffect(() => {
    listRecipes().then((rs) => {
      setKnownTags([...new Set([...DEFAULT_TAGS, ...rs.flatMap((r) => r.tags)])])
    }).catch(() => {})
    listCategories().then(setCats).catch(() => {})
    if (id) {
      getRecipe(id).then((r) => {
        const { id: _i, created_at: _c, updated_at: _u, ...rest } = r
        setDraft(rest)
        setIngredientsText(r.ingredients.join('\n'))
        setStepsText(r.steps.join('\n\n'))
      })
    }
  }, [id])

  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => setDraft((d) => ({ ...d, [k]: v }))

  async function doImport() {
    if (!importUrl) return
    // Vidéo YouTube : pas de recette lisible dans la page, on garde le lien (lecteur intégré sur la fiche).
    const yt = findYouTube(importUrl)
    if (yt) {
      setDraft((d) => ({ ...d, source_type: 'site', source: d.source || 'YouTube', source_url: importUrl.trim(),
        photo_url: d.photo_url || `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg` }))
      setStatus('Lien YouTube ajouté : la vidéo s’affichera sur la fiche. Complète le titre, les ingrédients et les étapes.')
      return
    }
    setBusy(true)
    setStatus('Lecture de la page…')
    try {
      const r = await importFromUrl(importUrl)
      const { suggested_tags = [], error: _e, ...fields } = r
      setDraft((d) => ({ ...d, ...fields, tags: [...new Set([...d.tags, ...suggested_tags])] }))
      setIngredientsText((fields.ingredients ?? []).join('\n'))
      setStepsText((fields.steps ?? []).join('\n\n'))
      setStatus('Recette importée : vérifiez et complétez avant d’enregistrer.')
    } catch (e) {
      setStatus((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function doPhotoImport(file?: File) {
    if (!file) return
    setBusy(true)
    setStatus('Lecture de la page… (quelques secondes)')
    try {
      const r = await importFromPhoto(file)
      const { suggested_tags = [], error: _e, ...fields } = r
      setDraft((d) => ({ ...d, ...fields, tags: [...new Set([...d.tags, ...suggested_tags])] }))
      setIngredientsText((fields.ingredients ?? []).join('\n'))
      setStepsText((fields.steps ?? []).join('\n\n'))
      setStatus('Recette lue : vérifiez les quantités, puis indiquez le livre et la page dans « Détail ».')
    } catch (e) {
      setStatus((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function onPhoto(file?: File) {
    if (!file) return
    setBusy(true)
    setStatus('Envoi de la photo…')
    try {
      set('photo_url', await uploadPhoto(file))
      setStatus('')
    } catch (e) {
      setStatus((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const saved = await saveRecipe({
        ...draft,
        ingredients: lines(ingredientsText),
        steps: stepsText.split(/\n\s*\n|\n(?=\d+[.)]\s)/),
      }, id)
      navigate(`/recette/${saved.id}`)
    } catch (e) {
      setStatus((e as Error).message)
      setBusy(false)
    }
  }

  const num = (v: string) => (v === '' ? null : Number(v))

  return (
    <main className="page narrow">
      <h1>{id ? 'Modifier la recette' : 'Nouvelle recette'}</h1>

      {!id && (
        <section className="card stack">
          <label>Importer depuis un site
            <div className="row">
              <input type="url" placeholder="https://…" value={importUrl} onChange={(e) => setImportUrl(e.target.value)} />
              <button type="button" className="btn" onClick={doImport} disabled={busy || !importUrl}>Importer</button>
            </div>
          </label>
          <p className="muted small">Fonctionne avec la plupart des sites de recettes.</p>
          {import.meta.env.VITE_PHOTO_FUNCTION && (
            <>
              <label>Ou depuis une photo d’un livre
                <input type="file" accept="image/*" disabled={busy} onChange={(e) => { doPhotoImport(e.target.files?.[0]); e.target.value = '' }} />
              </label>
              <p className="muted small">Prenez la page bien à plat, en entier.</p>
            </>
          )}
          <p className="muted small">Sinon, remplissez à la main ci-dessous.</p>
        </section>
      )}

      {status && <p className="status">{status}</p>}

      <form onSubmit={submit} className="stack">
        <label>Titre<input required value={draft.title} onChange={(e) => set('title', e.target.value)} /></label>
        <label>Description<textarea rows={2} value={draft.description ?? ''} onChange={(e) => set('description', e.target.value)} /></label>

        <label>Catégorie <Link to="/categories" className="small">gérer la liste</Link>
          <CategorySelect categories={cats} value={draft.category_id} onChange={(c) => set('category_id', c)} emptyLabel="Sans catégorie" />
        </label>

        <fieldset>
          <legend>Tags</legend>
          <TagInput value={draft.tags} suggestions={knownTags} onChange={(t) => set('tags', t)} />
        </fieldset>

        <label>Ingrédients <span className="muted small">(un par ligne)</span>
          <textarea rows={8} value={ingredientsText} onChange={(e) => setIngredientsText(e.target.value)} placeholder={'250 g de farine\n3 œufs\n…'} />
        </label>
        <label>Étapes <span className="muted small">(séparées par une ligne vide)</span>
          <textarea rows={10} value={stepsText} onChange={(e) => setStepsText(e.target.value)} />
        </label>

        <div className="row3">
          <label>Portions<input value={draft.servings ?? ''} onChange={(e) => set('servings', e.target.value)} placeholder="4 personnes" /></label>
          <label>Préparation (min)<input type="number" min={0} value={draft.prep_minutes ?? ''} onChange={(e) => set('prep_minutes', num(e.target.value))} /></label>
          <label>Cuisson (min)<input type="number" min={0} value={draft.cook_minutes ?? ''} onChange={(e) => set('cook_minutes', num(e.target.value))} /></label>
        </div>

        <div className="row3">
          <label>Source
            <select value={draft.source_type} onChange={(e) => set('source_type', e.target.value as SourceType)}>
              {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="span2">Détail <span className="muted small">(livre et page, site…)</span>
            <input value={draft.source ?? ''} onChange={(e) => set('source', e.target.value)} />
          </label>
        </div>
        <label>Lien<input type="url" value={draft.source_url ?? ''} onChange={(e) => set('source_url', e.target.value)} /></label>

        <label>Photo
          {draft.photo_url && <img className="preview" src={draft.photo_url} alt="" />}
          <input type="file" accept="image/*" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>

        <label>Note
          <select value={draft.rating ?? ''} onChange={(e) => set('rating', num(e.target.value))}>
            <option value="">Pas encore notée</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}
          </select>
        </label>
        <label>Nos notes<textarea rows={3} value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value)} placeholder="Moins de sucre, cuisson 5 min de plus…" /></label>

        <div className="actions">
          <button className="btn primary" disabled={busy}>Enregistrer</button>
          <button type="button" className="btn ghost" onClick={() => navigate(-1)}>Annuler</button>
        </div>
      </form>
    </main>
  )
}
