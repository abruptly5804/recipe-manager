// Portions ajustables et minuteurs du mode cuisine.

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }

// « 4 personnes », « 6 parts », « 4 à 6 » → 4 (null si aucun nombre).
export function parseServings(s: string | null): number | null {
  const m = /(\d+(?:[.,]\d+)?)/.exec(s ?? '')
  return m ? parseFloat(m[1].replace(',', '.')) : null
}

// Affiche une quantité proprement : fractions simples, arrondis adaptés.
function formatNumber(n: number, unit: string): string {
  const u = unit.toLowerCase()
  if (/^(g|gr|ml)$/.test(u)) return String(n >= 100 ? Math.round(n / 5) * 5 : Math.round(n))
  const whole = Math.floor(n)
  const frac = n - whole
  const nice: [number, string][] = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']]
  if (n < 10) {
    const [v, sym] = nice.reduce((best, cur) => (Math.abs(cur[0] - frac) < Math.abs(best[0] - frac) ? cur : best))
    if (Math.abs(v - frac) < 0.06) {
      const w = v === 1 ? whole + 1 : whole
      return sym ? (w ? `${w} ${sym}` : sym) : String(w)
    }
    return (Math.round(n * 10) / 10).toString().replace('.', ',')
  }
  return String(Math.round(n))
}

// Multiplie les quantités d'une ligne d'ingrédient : « 200 g de farine » ×1,5 → « 300 g de farine ».
// Seuls les nombres suivis d'une unité ou placés en début de ligne sont modifiés (pas « 10 cm », « 180 °C »).
const NUM = '(\\d+(?:[.,]\\d+)?(?:\\s?\\/\\s?\\d+)?|[½¼¾⅓⅔⅛]|\\d+\\s?[½¼¾⅓⅔⅛])'
const UNITS = 'kg|g|gr|mg|l|dl|cl|ml|c\\.?\\s?à\\s?[sc]\\.?|cuill[eè]res?|cs|cc|pinc[ée]es?|sachets?|bo[iî]tes?|tranches?|gousses?|brins?|bottes?|verres?|tasses?|pots?|feuilles?|morceaux?|filets?|pav[ée]s?|branches?|poign[ée]es?|noix|noisettes?'
const RE = new RegExp(`(^|\\s|\\()${NUM}(\\s?)(${UNITS})?(?=[\\s.,)]|$)`, 'gi')

function toNumber(s: string): number {
  s = s.replace(/\s/g, '')
  const f = Object.entries(FRACTIONS).find(([k]) => s.endsWith(k))
  if (f) return (parseFloat(s.slice(0, -1)) || 0) + f[1]
  if (s.includes('/')) { const [a, b] = s.split('/'); return parseFloat(a) / parseFloat(b) }
  return parseFloat(s.replace(',', '.'))
}

export function scaleIngredient(line: string, factor: number): string {
  if (factor === 1) return line
  let first = true
  return line.replace(RE, (all, before: string, num: string, space: string, unit: string | undefined, offset: number) => {
    const atStart = first && line.slice(0, offset).trim() === ''
    first = false
    if (!unit && !atStart) return all // nombre isolé au milieu : on n'y touche pas
    const n = toNumber(num)
    if (!isFinite(n)) return all
    return `${before}${formatNumber(n * factor, unit ?? '')}${space}${unit ?? ''}`
  })
}

// Durées citées dans une étape : « 10 min », « 1 h 30 », « 45 minutes », « 2 heures ».
export interface Duration { label: string; seconds: number }
export function findDurations(step: string): Duration[] {
  const out: Duration[] = []
  const re = /(\d+)\s?(?:h|heures?)\s?(\d{1,2})?(?:\s?min(?:utes?)?)?|(\d+)(?:\s?(?:à|-)\s?(\d+))?\s?(?:min(?:utes?)?|mn)\b|(\d+)\s?(?:s|sec(?:ondes?)?)\b/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(step))) {
    let s = 0
    if (m[1]) s = +m[1] * 3600 + (m[2] ? +m[2] * 60 : 0)
    else if (m[3]) s = +(m[4] ?? m[3]) * 60 // « 10 à 12 min » → 12 min
    else if (m[5]) s = +m[5]
    if (s > 0 && !out.some((d) => d.seconds === s)) out.push({ label: m[0].trim(), seconds: s })
  }
  return out
}

export function formatTimer(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

// Quantité en tête d'une ligne d'ingrédient, ramenée à une unité de base (g, ml ou pièces).
// « 5 œufs » → 5 pièces ; « 200 g de farine » → 200 g ; « 1/2 l de lait » → 500 ml. null si rien de lisible.
export function parseQuantity(line: string): { n: number; base: '' | 'g' | 'ml' } | null {
  const m = new RegExp(`^\\s*${NUM}(\\s?)(${UNITS})?(?=[\\s.,)]|$)`, 'i').exec(line)
  if (!m) return null
  const n = toNumber(m[1])
  if (!isFinite(n)) return null
  return toBase(n, m[3] ?? '')
}

export function toBase(n: number, unit: string): { n: number; base: '' | 'g' | 'ml' } | null {
  const u = unit.toLowerCase().replace(/\.$/, '')
  if (!u || u === 'pièce' || u === 'pièces') return { n, base: '' }
  if (u === 'g' || u === 'gr') return { n, base: 'g' }
  if (u === 'kg') return { n: n * 1000, base: 'g' }
  if (u === 'mg') return { n: n / 1000, base: 'g' }
  if (u === 'ml') return { n, base: 'ml' }
  if (u === 'cl') return { n: n * 10, base: 'ml' }
  if (u === 'dl') return { n: n * 100, base: 'ml' }
  if (u === 'l') return { n: n * 1000, base: 'ml' }
  return null // cuillères, sachets… : pas comparable au stock
}
