// Mattbilder erkennen, solange das Matt erst droht: Wer setzt matt, auf welchem Feld, und welche Figur hilft ihm dabei?
// Die Anordnung allein beweist nichts. Als Drohung zählt nur, was bei einem weiteren eigenen Zug wirklich matt wäre.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { andere, linieVon, reiheVon } from '../coach/profil'
import { uciVon } from '../game/notation'
import { abstand } from '../taktik/angriff'
import { mattAus, type Matt, type Mattfigur } from '../taktik/matt'

/** Dame oder Turm, dazu die Figur, die hilft. In dieser Reihenfolge lernt man sie. */
export type Paar = 'dl' | 'dt' | 'ds' | 'db' | 'tl' | 'ts'
export const PAARE: Paar[] = ['dl', 'dt', 'ds', 'db', 'tl', 'ts']

export interface Mattplan {
  /** Einer der sechs Aufbauten. null: ein anderes Mattbild. */
  paar: Paar | null
  /** So setzt man matt, wenn der Gegner nichts dagegen tut. */
  zug: Move
  mattfeld: Square
  koenig: Square
  /** Setzt matt und steht jetzt noch hier. */
  geber: Mattfigur
  /** Deckt das Mattfeld oder nimmt dem König die Auswege. */
  helfer: Mattfigur | null
  /** Alle anderen, ohne die es kein Matt wäre. */
  weitere: Mattfigur[]
}

const aufRand = (feld: Square) => ({ linie: 'ah'.includes(feld[0]), reihe: '18'.includes(feld[1]) })

/** Dieselbe Stellung, aber die Seite `ich` ist am Zug. null, wenn das nicht geht, weil der andere König im Schach steht. */
export function amZugWaere(fen: string, ich: Color): Chess | null {
  const spiel = new Chess(fen)
  if (spiel.turn() === ich) return spiel
  if (spiel.isCheck()) return null
  spiel.setTurn(ich)
  return spiel
}

function paarVon(z: Move, m: Matt): { paar: Paar; helfer: Mattfigur } | null {
  // Abzugsschach, Doppelschach und Umwandlung gehören zu keinem der sechs Bilder.
  if (z.promotion || m.geber.length !== 1 || m.geber[0].feld !== z.to) return null
  const deckt = m.helfer.filter((h) => h.deckt.some((f) => f.feld === z.to))
  const nah = abstand(z.to, m.koenig) === 1
  if (z.piece === 'q' && nah) {
    const nach: Partial<Record<PieceSymbol, Paar>> = { b: 'dl', r: 'dt', n: 'ds', p: 'db' }
    const helfer = deckt.find((h) => nach[h.art])
    return helfer ? { paar: nach[helfer.art]!, helfer } : null
  }
  if (z.piece !== 'r') return null
  const rand = aufRand(m.koenig)
  const laeufer = m.helfer.find((h) => h.art === 'b' && (h.nimmt.length > 0 || h.deckt.length > 0))
  if (laeufer && ((rand.linie && z.to[0] === m.koenig[0]) || (rand.reihe && z.to[1] === m.koenig[1]))) return { paar: 'tl', helfer: laeufer }
  const springer = deckt.find((h) => h.art === 'n' && Math.abs(linieVon(h.feld) - linieVon(m.koenig)) === 2 && Math.abs(reiheVon(h.feld) - reiheVon(m.koenig)) === 2)
  return springer && rand.linie && rand.reihe && nah ? { paar: 'ts', helfer: springer } : null
}

/** Das Mattbild zu einem Zug, der matt setzt. */
export function planZu(z: Move): Mattplan | null {
  const m = mattAus(z.after)
  if (!m) return null
  const bild = paarVon(z, m)
  const nurFeld = ({ feld, art }: Mattfigur) => ({ feld, art })
  return {
    paar: bild?.paar ?? null, zug: z, mattfeld: z.to, koenig: m.koenig,
    geber: { feld: z.from, art: z.piece },
    helfer: bild ? nurFeld(bild.helfer) : m.helfer[0] ? nurFeld(m.helfer[0]) : null,
    weitere: m.helfer.filter((h) => h.feld !== (bild?.helfer ?? m.helfer[0])?.feld).map(nurFeld),
  }
}

/** Merkt sich die letzten Ergebnisse. Tipps, Fragen und Erklärungen brauchen zu einer Stellung immer wieder dieselben. */
export function gemerkt<A extends unknown[], E>(rechne: (...a: A) => E, schluessel: (...a: A) => string): (...a: A) => E {
  const bekannt = new Map<string, E>()
  return (...a) => {
    const k = schluessel(...a)
    if (!bekannt.has(k)) {
      if (bekannt.size >= 300) bekannt.delete(bekannt.keys().next().value!)
      bekannt.set(k, rechne(...a))
    }
    return bekannt.get(k)!
  }
}

/** Jedes Matt in einem Zug, das `ich` hätte. Ist der Gegner dran, sind das die Drohungen. Die sechs Aufbauten kommen zuerst. */
export const mattplaene = gemerkt((fen: string, ich: Color): Mattplan[] => {
  const spiel = amZugWaere(fen, ich)
  if (!spiel) return []
  // Erst die kurze Schreibweise: Sie zeigt schon, ob es überhaupt ein Matt gibt.
  if (!spiel.moves().some((san) => san.endsWith('#'))) return []
  const plaene = spiel.moves({ verbose: true }).filter((z) => z.san.endsWith('#')).map(planZu).filter((p) => p !== null)
  const rang = (p: Mattplan) => (p.paar ? PAARE.indexOf(p.paar) : PAARE.length)
  return plaene.sort((a, b) => rang(a) - rang(b) || uciVon(a.zug).localeCompare(uciVon(b.zug)))
}, (fen, ich) => fen + ich)

const hatMatt = (fen: string, ich: Color): boolean => amZugWaere(fen, ich)?.moves().some((san) => san.endsWith('#')) ?? false

/** Gibt es ein Matt in einem Zug? Schneller als `mattplaene`. */
export const kannMatt = gemerkt(hatMatt, (fen, ich) => fen + ich)

export type Abwehrart = 'schach' | 'schlagen' | 'sperren' | 'decken' | 'ausweg'

export interface Abwehr {
  zug: Move
  art: Abwehrart
}

/**
 * Alle Züge, nach denen das drohende Matt nicht mehr geht. Vollständig durchgespielt: Ist die Liste leer,
 * kommt das Matt gegen jede Antwort.
 */
export const abwehrzuege = gemerkt((fen: string, plan: Mattplan): Abwehr[] => {
  const spiel = new Chess(fen)
  const ich = andere(spiel.turn())
  const beteiligt = [plan.geber, ...(plan.helfer ? [plan.helfer] : []), ...plan.weitere].map((f) => f.feld)
  return spiel.moves({ verbose: true }).flatMap((zug) => {
    // Meist geht das geplante Matt trotzdem. Erst wenn nicht, wird nach jedem anderen gesucht.
    if (new Chess(zug.after).moves({ square: plan.geber.feld }).some((san) => san.endsWith('#')) || hatMatt(zug.after, ich)) return []
    if (/[+#]$/.test(zug.san)) return [{ zug, art: 'schach' as const }]
    if (zug.captured && beteiligt.includes(zug.to)) return [{ zug, art: 'schlagen' as const }]
    return [{ zug, art: woranScheitert(zug.after, plan) }]
  })
}, (fen, plan) => `${fen} ${plan.zug.before} ${plan.zug.lan}`)

/** Der Gegner hat sich gewehrt: Was wird jetzt aus dem Zug, der matt setzen sollte? */
function woranScheitert(fen: string, plan: Mattplan): Abwehrart {
  const spiel = new Chess(fen)
  try {
    spiel.move({ from: plan.zug.from, to: plan.zug.to, promotion: plan.zug.promotion })
  } catch {
    return 'sperren'
  }
  if (!spiel.isCheck()) return 'sperren'
  const antworten = spiel.moves({ verbose: true })
  if (antworten.some((z) => z.piece === 'k' && z.to === plan.mattfeld)) return 'sperren'
  return antworten.some((z) => z.piece !== 'k') ? 'decken' : 'ausweg'
}
