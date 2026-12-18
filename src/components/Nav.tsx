import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'

// Icônes au trait (même style partout), pour le menu du haut et la barre du bas sur téléphone.
const ICONS: Record<string, string> = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  book: '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 8h8M8 12h6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  cart: '<path d="M5 7h14l-1.5 9h-11z"/><circle cx="9" cy="20" r="1"/><circle cx="16" cy="20" r="1"/><path d="M5 7L4 4H2"/>',
  box: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 12h16M10 7h4M10 16h4"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
}
export function Icon({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
}

const MAIN = [
  { to: '/', label: 'Accueil', icon: 'home', end: true },
  { to: '/recettes', label: 'Recettes', icon: 'book' },
  { to: '/planning', label: 'Repas', icon: 'calendar' },
  { to: '/courses', label: 'Courses', icon: 'cart' },
  { to: '/reserves', label: 'Réserves', icon: 'box' },
] as const

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'Accueil'], [/^\/recettes/, 'Recettes'], [/^\/planning/, 'Repas'], [/^\/courses/, 'Courses'],
  [/^\/reserves/, 'Réserves'], [/^\/stats/, 'Statistiques'], [/^\/categories/, 'Catégories'], [/^\/nouvelle/, 'Nouvelle recette'],
]

export default function Nav() {
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()

  // Changement de page : on remonte en haut, on referme le menu et on met à jour le titre de l'onglet.
  useEffect(() => {
    window.scrollTo(0, 0)
    setMenu(false)
    const t = TITLES.find(([re]) => re.test(pathname))?.[1]
    if (t) document.title = `${t} · Nos recettes`
  }, [pathname])

  useEffect(() => {
    if (!menu) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [menu])

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">Nos recettes</Link>
        <nav className="nav-main" aria-label="Menu principal">
          {MAIN.slice(1).map((m) => (
            <NavLink key={m.to} to={m.to} className="btn ghost small"><Icon name={m.icon} size={18} /> {m.label}</NavLink>
          ))}
        </nav>
        <div className="nav-actions" ref={ref}>
          <Link to="/nouvelle" className="btn primary small" aria-label="Nouvelle recette"><Icon name="plus" size={18} /><span className="hide-phone">Recette</span></Link>
          <button className="btn ghost small" aria-haspopup="menu" aria-expanded={menu} aria-label="Plus" onClick={() => setMenu(!menu)}><Icon name="more" /></button>
          {menu && (
            <div className="nav-menu" role="menu">
              <Link role="menuitem" to="/stats">Statistiques</Link>
              <Link role="menuitem" to="/categories">Catégories</Link>
              <button role="menuitem" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
            </div>
          )}
        </div>
      </header>
      {/* Téléphone : les 5 rubriques en bas de l'écran, à portée de pouce. */}
      <nav className="tabbar" aria-label="Rubriques">
        {MAIN.map((m) => (
          <NavLink key={m.to} to={m.to} end={'end' in m} className="tab"><Icon name={m.icon} size={22} /><span>{m.label}</span></NavLink>
        ))}
      </nav>
    </>
  )
}
