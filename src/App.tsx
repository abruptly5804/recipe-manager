import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom'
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
import Cellar from './pages/Cellar'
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
      <header className="topbar">
        <Link to="/" className="brand">🍲 Nos recettes</Link>
        <nav>
          <NavLink to="/recettes" className="btn ghost small">Recettes</NavLink>
          <NavLink to="/planning" className="btn ghost small">Planning</NavLink>
          <NavLink to="/courses" className="btn ghost small">Courses</NavLink>
          <NavLink to="/reserves" className="btn ghost small">Réserves</NavLink>
          <NavLink to="/cave" className="btn ghost small">Cave</NavLink>
          <NavLink to="/stats" className="btn ghost small" title="Statistiques">📊</NavLink>
          <NavLink to="/categories" className="btn ghost small">Catégories</NavLink>
          <Link to="/nouvelle" className="btn primary small">+ Recette</Link>
          <button className="btn ghost small" onClick={() => supabase.auth.signOut()}>Déconnexion</button>
        </nav>
      </header>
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
        <Route path="/cave" element={<Cellar />} />
        <Route path="/stats" element={<Stats />} />
      </Routes>
    </BrowserRouter>
  )
}
