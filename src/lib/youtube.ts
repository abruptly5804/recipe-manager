// Vidéo YouTube d'une recette : lien dans « Lien de la source », la description ou les notes.
const RE = /(?:youtube\.com\/(?:watch\?[^\s]*?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})([^\s]*)/i

export interface YouTubeVideo { id: string; start: number; shorts: boolean }

export function findYouTube(...texts: (string | null | undefined)[]): YouTubeVideo | null {
  for (const t of texts) {
    const m = t ? RE.exec(t) : null
    if (!m) continue
    // Début éventuel : t=90, t=1m30s, start=90
    const q = /[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?/.exec(m[2] ?? '')
    const start = q ? (+(q[1] ?? 0)) * 3600 + (+(q[2] ?? 0)) * 60 + (+(q[3] ?? 0)) : 0
    return { id: m[1], start, shorts: /shorts\//i.test(m[0]) }
  }
  return null
}

// Lecteur sans cookies publicitaires (youtube-nocookie.com).
export function embedUrl(v: YouTubeVideo): string {
  return `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1${v.start ? `&start=${v.start}` : ''}`
}
