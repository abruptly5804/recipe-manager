import { normalize } from './types'
import type { WineColor } from './wine'

// Repères de garde et d'accords, d'après l'appellation, la région ou les cépages.
// Ce sont des moyennes : un grand cru ou une petite cuvée peuvent s'en écarter.
interface Rule {
  keys: string[] // mots-clés cherchés dans l'appellation, la région ou le nom
  color?: WineColor // la règle ne vaut que pour cette couleur
  keep: [number, number] // à boire de millésime + a jusqu'à millésime + b
  pairings: string[]
}

const VR = 'Viande rouge', VB = 'Viande blanche', VO = 'Volaille', GI = 'Gibier', PO = 'Poisson', FM = 'Fruits de mer'
const FR = 'Fromage', CH = 'Charcuterie', PP = 'Pâtes et pizza', EP = 'Plats épicés', BB = 'Barbecue', VE = 'Végétarien'
const AP = 'Apéritif', DE = 'Dessert'

// Du plus précis au plus général : la première règle qui correspond l'emporte.
const RULES: Rule[] = [
  // Bordeaux
  { keys: ['pauillac', 'margaux', 'saint-julien', 'saint julien', 'saint-estephe', 'pessac', 'pomerol'], color: 'rouge', keep: [6, 20], pairings: [VR, GI, FR] },
  { keys: ['saint-emilion', 'saint emilion', 'fronsac', 'lalande'], color: 'rouge', keep: [4, 15], pairings: [VR, GI, FR] },
  { keys: ['haut-medoc', 'medoc', 'graves', 'listrac', 'moulis'], color: 'rouge', keep: [4, 12], pairings: [VR, GI, FR] },
  { keys: ['bordeaux superieur', 'cotes de bordeaux', 'blaye', 'bourg', 'castillon'], color: 'rouge', keep: [2, 8], pairings: [VR, VB, FR] },
  { keys: ['sauternes', 'barsac', 'loupiac', 'monbazillac', 'cadillac'], keep: [5, 30], pairings: [DE, FR, AP] },
  { keys: ['entre-deux-mers', 'entre deux mers'], keep: [0, 3], pairings: [PO, FM, AP] },
  // Bourgogne
  { keys: ['chablis'], keep: [1, 8], pairings: [FM, PO, VO] },
  { keys: ['meursault', 'montrachet', 'corton-charlemagne', 'pouilly-fuisse', 'pouilly fuisse'], color: 'blanc', keep: [2, 12], pairings: [PO, VO, VB, FR] },
  { keys: ['gevrey', 'chambolle', 'vosne', 'nuits-saint-georges', 'nuits saint georges', 'pommard', 'volnay', 'clos de vougeot', 'corton'], color: 'rouge', keep: [5, 18], pairings: [VR, GI, VO, FR] },
  { keys: ['macon', 'saint-veran', 'bourgogne aligote', 'aligote', 'rully', 'montagny'], color: 'blanc', keep: [0, 4], pairings: [PO, VO, FR, AP] },
  { keys: ['mercurey', 'givry', 'hautes-cotes', 'bourgogne'], color: 'rouge', keep: [2, 8], pairings: [VO, VB, VR, CH] },
  // Beaujolais
  { keys: ['morgon', 'moulin-a-vent', 'moulin a vent'], keep: [2, 10], pairings: [VR, VO, CH, FR] },
  { keys: ['fleurie', 'brouilly', 'chiroubles', 'julienas', 'saint-amour', 'chenas', 'regnie', 'cote de brouilly'], keep: [1, 6], pairings: [CH, VO, VB, PP] },
  { keys: ['beaujolais'], keep: [0, 3], pairings: [CH, PP, BB, VO] },
  // Rhône
  { keys: ['hermitage', 'cote-rotie', 'cote rotie', 'cornas', 'chateauneuf'], color: 'rouge', keep: [5, 20], pairings: [VR, GI, EP] },
  { keys: ['crozes', 'saint-joseph', 'saint joseph', 'gigondas', 'vacqueyras', 'rasteau', 'cairanne', 'lirac'], color: 'rouge', keep: [3, 12], pairings: [VR, GI, BB, EP] },
  { keys: ['condrieu'], keep: [1, 5], pairings: [PO, VO, EP, AP] },
  { keys: ['tavel'], keep: [0, 4], pairings: [EP, BB, CH, PO] },
  { keys: ['cotes du rhone', 'cotes-du-rhone', 'ventoux', 'luberon', 'costieres'], color: 'rouge', keep: [1, 6], pairings: [VR, BB, PP, EP] },
  // Loire
  { keys: ['sancerre', 'pouilly-fume', 'pouilly fume', 'menetou', 'quincy', 'reuilly', 'touraine'], color: 'blanc', keep: [0, 5], pairings: [FR, PO, FM, AP] },
  { keys: ['muscadet'], keep: [0, 4], pairings: [FM, PO, AP] },
  { keys: ['vouvray', 'savennieres', 'montlouis', 'saumur'], color: 'blanc', keep: [2, 15], pairings: [PO, VO, VB, FR] },
  { keys: ['coteaux du layon', 'bonnezeaux', 'quarts de chaume'], keep: [5, 30], pairings: [DE, FR, AP] },
  { keys: ['chinon', 'bourgueil', 'saumur-champigny', 'saumur champigny', 'saint-nicolas'], color: 'rouge', keep: [2, 10], pairings: [VB, VO, VR, CH] },
  // Alsace
  { keys: ['vendanges tardives', 'selection de grains nobles'], keep: [5, 25], pairings: [DE, FR] },
  { keys: ['alsace', 'riesling', 'gewurztraminer', 'pinot gris'], color: 'blanc', keep: [1, 8], pairings: [PO, VB, EP, FR] },
  // Sud-Ouest, Languedoc, Provence, Jura, Savoie
  { keys: ['madiran', 'cahors', 'irouleguy'], color: 'rouge', keep: [4, 15], pairings: [VR, GI, CH] },
  { keys: ['jurancon'], keep: [2, 15], pairings: [DE, FR, AP] },
  { keys: ['gaillac', 'fronton', 'marcillac', 'buzet', 'bergerac'], color: 'rouge', keep: [1, 6], pairings: [VR, CH, BB] },
  { keys: ['pic saint-loup', 'pic saint loup', 'faugeres', 'saint-chinian', 'minervois', 'corbieres', 'terrasses du larzac', 'languedoc', 'roussillon', 'collioure'], color: 'rouge', keep: [2, 8], pairings: [VR, BB, EP, CH] },
  { keys: ['bandol'], color: 'rouge', keep: [6, 20], pairings: [VR, GI] },
  { keys: ['provence', 'bandol', 'cassis', 'bellet', 'palette'], color: 'rose', keep: [0, 2], pairings: [AP, BB, PO, EP] },
  { keys: ['vin jaune', 'chateau-chalon'], keep: [8, 50], pairings: [FR, VO] },
  { keys: ['jura', 'arbois', 'cotes du jura'], keep: [2, 10], pairings: [FR, VO, CH] },
  { keys: ['savoie', 'apremont', 'chignin', 'mondeuse', 'roussette'], keep: [0, 5], pairings: [FR, CH, PO] },
  // Effervescents
  { keys: ['champagne'], keep: [0, 6], pairings: [AP, FM, PO, DE] },
  { keys: ['cremant', 'blanquette', 'prosecco', 'cava', 'mousseux'], keep: [0, 3], pairings: [AP, DE] },
  // Étranger, les plus courants
  { keys: ['barolo', 'barbaresco', 'brunello'], keep: [8, 25], pairings: [VR, GI, FR] },
  { keys: ['chianti', 'montepulciano', 'valpolicella', 'primitivo', 'nero d avola'], keep: [1, 8], pairings: [PP, VR, CH] },
  { keys: ['rioja', 'ribera'], keep: [3, 15], pairings: [VR, BB, CH] },
  { keys: ['porto', 'port'], keep: [3, 40], pairings: [DE, FR] },
]

// À défaut, d'après le cépage principal.
const GRAPES: Record<string, { keep: [number, number]; pairings: string[] }> = {
  'cabernet sauvignon': { keep: [3, 12], pairings: [VR, GI, FR] },
  merlot: { keep: [2, 8], pairings: [VR, VB, FR] },
  'cabernet franc': { keep: [2, 8], pairings: [VB, VO, VR] },
  'pinot noir': { keep: [2, 8], pairings: [VO, VB, PO, FR] },
  syrah: { keep: [2, 10], pairings: [VR, GI, BB, EP] },
  grenache: { keep: [1, 6], pairings: [BB, EP, VR] },
  gamay: { keep: [0, 4], pairings: [CH, VO, PP] },
  malbec: { keep: [3, 12], pairings: [VR, BB] },
  tannat: { keep: [4, 15], pairings: [VR, GI] },
  mourvedre: { keep: [4, 15], pairings: [VR, GI] },
  chardonnay: { keep: [1, 6], pairings: [PO, VO, FR] },
  'sauvignon blanc': { keep: [0, 3], pairings: [FR, PO, FM, AP] },
  sauvignon: { keep: [0, 3], pairings: [FR, PO, FM, AP] },
  chenin: { keep: [1, 10], pairings: [PO, VO, FR] },
  riesling: { keep: [1, 10], pairings: [PO, FM, EP] },
  gewurztraminer: { keep: [1, 6], pairings: [EP, FR, DE] },
  viognier: { keep: [0, 4], pairings: [PO, VO, EP] },
  semillon: { keep: [1, 8], pairings: [PO, VO] },
  muscadet: { keep: [0, 3], pairings: [FM, PO] },
  vermentino: { keep: [0, 3], pairings: [PO, FM, AP, VE] },
}

const BY_COLOR: Record<WineColor, { keep: [number, number]; pairings: string[] }> = {
  rouge: { keep: [2, 7], pairings: [VR, FR, CH] },
  blanc: { keep: [0, 4], pairings: [PO, VO, FR] },
  rose: { keep: [0, 2], pairings: [AP, BB, EP] },
  effervescent: { keep: [0, 4], pairings: [AP, DE] },
  liquoreux: { keep: [3, 20], pairings: [DE, FR] },
}

export interface WineGuess {
  drink_from: number | null
  drink_until: number | null
  pairings: string[]
  basis: string // sur quoi repose l'estimation, pour l'afficher
}

export function guessWine(w: {
  color: WineColor; region: string | null; appellation: string | null; name: string; grapes: string[]; vintage: number | null
}): WineGuess {
  const text = ` ${normalize([w.appellation, w.region, w.name].filter(Boolean).join(' '))} `
  const rule = RULES.find((r) => (!r.color || r.color === w.color) && r.keys.some((k) => text.includes(normalize(k))))
  let keep: [number, number]
  let pairings: string[]
  let basis: string
  if (rule) {
    keep = rule.keep; pairings = rule.pairings
    basis = `appellation / région (${rule.keys.find((k) => text.includes(normalize(k)))})`
  } else {
    const g = w.grapes.map((x) => normalize(x)).find((x) => GRAPES[x])
    if (g) { keep = GRAPES[g].keep; pairings = GRAPES[g].pairings; basis = `cépage (${g})` }
    else { keep = BY_COLOR[w.color].keep; pairings = BY_COLOR[w.color].pairings; basis = 'couleur du vin' }
  }
  return {
    drink_from: w.vintage ? w.vintage + keep[0] : null,
    drink_until: w.vintage ? w.vintage + keep[1] : null,
    pairings,
    basis,
  }
}
