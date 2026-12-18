import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Nav from './components/Nav'
import { isConfigured, supabase } from './lib/supabase'
import Login from './pages/Login'
import Home from './pages/Home'
import RecipeList from './pages/RecipeList'
import RecipeView from './pages/RecipeView'
import RecipeEdit from './pages/RecipeEdit'
import Categories from './pages/Categories'
import Planning from './pages/Planning'
import Shopping from './pages/Shopping'
import Stock from './pages/Stock'
import Stats from './pages/Stats'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    if (!isConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!isConfigured) {
    return (
      <main className="page narrow">
        <h1>Configuration manquante</h1>
        <p>Renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY (voir README).</p>
      </main>
    )
  }
  if (session === undefined) return <main className="page narrow muted">Chargement…</main>
  if (!session) return <Login />

  return (
    <BrowserRouter>
      <Nav />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/recettes" element={<RecipeList />} />
        <Route path="/nouvelle" element={<RecipeEdit />} />
        <Route path="/recette/:id" element={<RecipeView />} />
        <Route path="/recette/:id/modifier" element={<RecipeEdit />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/planning" element={<Planning />} />
        <Route path="/courses" element={<Shopping />} />
        <Route path="/reserves" element={<Stock />} />
        <Route path="/cave" element={<Navigate to="/reserves?lieu=cave" replace />} />
        <Route path="/stats" element={<Stats />} />
      </Routes>
    </BrowserRouter>
  )
}
