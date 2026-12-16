import { useState } from 'react'
import { uploadPhoto } from '../lib/recipes'
import { UNITS, type ShoppingItem } from '../lib/shopping'

interface Props {
  item: ShoppingItem
  onSave: (patch: Partial<ShoppingItem>) => Promise<void>
  onRemovePhoto: () => Promise<void>
  onClose: () => void
}

// Détails d'un article : quantité + unité, commentaire, photo (pour cet achat seulement).
export default function ShoppingDetails({ item, onSave, onRemovePhoto, onClose }: Props) {
  const [qty, setQty] = useState(item.quantity ? String(item.quantity).replace('.', ',') : '')
  const [unit, setUnit] = useState(item.unit ?? '')
  const [note, setNote] = useState(item.note ?? '')
  const [busy, setBusy] = useState(false)

  async function save() {
    const q = parseFloat(qty.replace(',', '.'))
    await onSave({ quantity: q > 0 ? q : null, unit: unit || null, note: note.trim() || null })
    onClose()
  }

  async function photo(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const url = await uploadPhoto(file, 'courses/')
      await onSave({ photo_url: url })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="shop-details">
      <div className="row">
        <label className="qty">Quantité
          <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="ex. 500" />
        </label>
        <label className="unit">Unité
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            {UNITS.map((u) => <option key={u} value={u}>{u || 'pièce(s)'}</option>)}
          </select>
        </label>
      </div>
      <label>Commentaire
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex. marque, taille, rayon du fond…" />
      </label>
      <div className="shop-photo">
        {item.photo_url ? (
          <>
            <a href={item.photo_url} target="_blank" rel="noreferrer"><img src={item.photo_url} alt="Photo de l’article" /></a>
            <button type="button" className="btn ghost small danger" onClick={onRemovePhoto}>Retirer la photo</button>
          </>
        ) : (
          <label className="btn small">
            {busy ? 'Envoi…' : '📷 Ajouter une photo'}
            <input type="file" accept="image/*" hidden onChange={(e) => photo(e.target.files?.[0])} />
          </label>
        )}
      </div>
      <p className="muted small">La photo et le commentaire ne valent que pour cet achat : ils sont effacés quand l’article quitte la liste.</p>
      <div className="row">
        <button type="button" className="btn primary small" onClick={save}>Enregistrer</button>
        <button type="button" className="btn ghost small" onClick={onClose}>Fermer</button>
      </div>
    </div>
  )
}
