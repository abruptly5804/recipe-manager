import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    const { error } = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (error) setMessage(error.message)
    else if (mode === 'up') setMessage('Compte créé. Confirmez votre adresse via l’e-mail reçu, puis connectez-vous.')
  }

  return (
    <main className="page narrow login">
      <h1>🍲 Nos recettes</h1>
      <form onSubmit={submit} className="card stack">
        <label>E-mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        <label>Mot de passe<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
        <button className="btn primary" disabled={busy}>{mode === 'in' ? 'Se connecter' : 'Créer mon compte'}</button>
        {message && <p className="muted">{message}</p>}
        <button type="button" className="btn ghost small" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'Première fois ? Créer un compte' : 'J’ai déjà un compte'}
        </button>
      </form>
    </main>
  )
}
