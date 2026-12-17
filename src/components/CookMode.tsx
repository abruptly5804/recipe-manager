import { useEffect, useRef, useState } from 'react'
import { findDurations, formatTimer } from '../lib/cooking'
import type { YouTubeVideo } from '../lib/youtube'
import YouTubePlayer from './YouTubePlayer'

interface Timer { id: number; label: string; end: number; total: number; done: boolean }

interface Props {
  title: string
  steps: string[]
  ingredients: string[] // déjà ajustés aux portions choisies
  servingsLabel: string
  onClose: () => void
  video?: YouTubeVideo | null
}

// Mode cuisine : plein écran, une étape à la fois en grand, écran maintenu allumé, minuteurs.
// L'étape 0 est la préparation des ingrédients (à cocher), puis viennent les étapes de la recette.
export default function CookMode({ title, steps, ingredients, servingsLabel, onClose, video }: Props) {
  const [i, setI] = useState(0) // 0 = préparation des ingrédients, k = étape k
  const [ready, setReady] = useState<Set<number>>(new Set()) // ingrédients cochés à l'étape 0
  const [showIng, setShowIng] = useState(false)
  const [showVideo, setShowVideo] = useState(false)
  const [timers, setTimers] = useState<Timer[]>([])
  const [now, setNow] = useState(Date.now())
  const [wakeOk, setWakeOk] = useState<boolean | null>(null)
  const touch = useRef<number | null>(null)
  const last = steps.length // dernier indice (étape 0 incluse)
  // Changer d'étape referme le volet Ingrédients, pour que les flèches fassent vraiment avancer.
  const go = (n: number) => { setShowIng(false); setI(Math.max(0, Math.min(last, n))) }
  const goBy = (d: number) => { setShowIng(false); setI((x) => Math.max(0, Math.min(last, x + d))) }

  // Garder l'écran allumé (Wake Lock), et le redemander quand on revient sur l'onglet.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    async function ask() {
      try {
        lock = (await nav.wakeLock?.request('screen')) ?? null
        setWakeOk(!!lock)
      } catch {
        setWakeOk(false)
      }
    }
    ask()
    const vis = () => document.visibilityState === 'visible' && ask()
    document.addEventListener('visibilitychange', vis)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('visibilitychange', vis)
      document.body.style.overflow = ''
      lock?.release().catch(() => {})
    }
  }, [])

  // Horloge des minuteurs + alerte quand l'un se termine.
  useEffect(() => {
    if (!timers.some((t) => !t.done)) return
    const id = setInterval(() => {
      const n = Date.now()
      setNow(n)
      setTimers((ts) => ts.map((t) => {
        if (!t.done && n >= t.end) { ring(t.label); return { ...t, done: true } }
        return t
      }))
    }, 500)
    return () => clearInterval(id)
  }, [timers])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); goBy(1) }
      if (e.key === 'ArrowLeft') goBy(-1)
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [last, onClose]) // eslint-disable-line react-hooks/exhaustive-deps

  function start(label: string, seconds: number) {
    setTimers((ts) => [...ts, { id: Date.now(), label, end: Date.now() + seconds * 1000, total: seconds, done: false }])
    setNow(Date.now())
  }

  const step = i > 0 ? steps[i - 1] ?? '' : ''
  const durations = findDurations(step)

  return (
    <div className="cook" role="dialog" aria-label="Mode cuisine"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return
        const dx = e.changedTouches[0].clientX - touch.current
        if (dx < -60) goBy(1)
        if (dx > 60) goBy(-1)
        touch.current = null
      }}>
      <header className="cook-top">
        <strong className="cook-title">{title}</strong>
        <button className={`btn small ${showIng ? 'primary' : ''}`} onClick={() => setShowIng(!showIng)}>🥕 Ingrédients</button>
        {video && <button className={`btn small ${showVideo ? 'primary' : ''}`} onClick={() => setShowVideo(!showVideo)}>▶ Vidéo</button>}
        <button className="btn small" onClick={onClose}>✕ Quitter</button>
      </header>

      {timers.length > 0 && (
        <div className="cook-timers">
          {timers.map((t) => (
            <span key={t.id} className={`cook-timer ${t.done ? 'done' : ''}`}>
              ⏱ {t.done ? 'Terminé !' : formatTimer((t.end - now) / 1000)} <small>{t.label}</small>
              <button className="icon" onClick={() => setTimers((ts) => ts.filter((x) => x.id !== t.id))} aria-label="Arrêter">✕</button>
            </span>
          ))}
        </div>
      )}

      {video && showVideo && <div className="cook-video"><YouTubePlayer video={video} title={title} /></div>}

      {showIng ? (
        <div className="cook-ing">
          <h2>Ingrédients <span className="muted small">{servingsLabel}</span></h2>
          <ul>{ingredients.map((x, k) => <li key={k}>{x}</li>)}</ul>
        </div>
      ) : i === 0 ? (
        <div className="cook-ing cook-prep">
          <p className="cook-count">Étape 0 · Préparer les ingrédients <span className="muted small">{servingsLabel}</span></p>
          {ingredients.length === 0 ? <p className="muted">Pas d’ingrédients renseignés.</p> : (
            <ul>
              {ingredients.map((x, k) => (
                <li key={k} className={ready.has(k) ? 'done' : ''}>
                  <label><input type="checkbox" checked={ready.has(k)} onChange={() => setReady((r) => { const n = new Set(r); if (n.has(k)) n.delete(k); else n.add(k); return n })} /> {x}</label>
                </li>
              ))}
            </ul>
          )}
          {ingredients.length > 0 && <p className="muted small">{ready.size} / {ingredients.length} prêts. Coche au fur et à mesure, puis passe à l’étape 1.</p>}
        </div>
      ) : steps.length === 0 ? (
        <p className="cook-step">Cette recette n’a pas d’étapes.</p>
      ) : (
        <div className="cook-main">
          <p className="cook-count">Étape {i} / {steps.length}</p>
          <p className="cook-step">{step}</p>
          {durations.length > 0 && (
            <div className="cook-durations">
              {durations.map((d) => (
                <button key={d.label} className="btn primary" onClick={() => start(d.label, d.seconds)}>⏱ Lancer {d.label}</button>
              ))}
            </div>
          )}
        </div>
      )}

      <footer className="cook-nav">
        <button className="btn" disabled={i === 0} onClick={() => goBy(-1)}>◀ Précédente</button>
        <div className="cook-dots">{[0, ...steps.map((_, k) => k + 1)].map((k) => <span key={k} className={`${k === 0 ? 'prep ' : ''}${k === i ? 'on' : k < i ? 'past' : ''}`} title={k === 0 ? 'Ingrédients' : `Étape ${k}`} onClick={() => go(k)} />)}</div>
        {i < last
          ? <button className="btn primary" onClick={() => goBy(1)}>{i === 0 ? 'Commencer ▶' : 'Suivante ▶'}</button>
          : <button className="btn primary" onClick={onClose}>Terminé 🎉</button>}
      </footer>
      {wakeOk === false && <p className="cook-warn small">L’écran pourrait se mettre en veille : ce navigateur ne permet pas de le garder allumé.</p>}
    </div>
  )
}

// Sonnerie (quelques bips) + vibration sur téléphone.
function ring(label: string) {
  try {
    navigator.vibrate?.([400, 200, 400, 200, 400])
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    for (let k = 0; k < 4; k++) {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = 880
      o.connect(g); g.connect(ctx.destination)
      const t = ctx.currentTime + k * 0.5
      g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4)
      o.start(t); o.stop(t + 0.4)
    }
    document.title = `⏱ ${label} : terminé !`
    setTimeout(() => (document.title = 'Nos recettes'), 8000)
  } catch { /* pas de son disponible */ }
}
