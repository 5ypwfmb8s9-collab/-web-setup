// Materialfragen: Was ist auf einem Feld zu holen, und wie steht es am Ende einer Zugfolge?
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { spieleUci } from '../game/notation'
import { EINEN, anzahl } from './sprache'

/** Übliche Figurenwerte. Der König ist unbezahlbar. */
export const WERT: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

/**
 * Was die Seite am Zug gewinnt, wenn auf `feld` nacheinander geschlagen wird
 * (immer mit der billigsten erlaubten Figur). 0, wenn sich Schlagen nicht lohnt.
 */
export function tauschgewinn(spiel: Chess, feld: Square): number {
  const ziel = spiel.get(feld)
  if (!ziel || ziel.color === spiel.turn() || ziel.type === 'k') return 0
  const wert = (f: Square) => WERT[spiel.get(f)?.type ?? 'k']
  const angreifer = spiel.attackers(feld, spiel.turn()).sort((a, b) => wert(a) - wert(b))
  for (const von of angreifer) {
    try {
      const zug = spiel.move({ from: von, to: feld, promotion: 'q' })
      const gewinn = WERT[ziel.type] + (zug.promotion ? WERT.q - WERT.p : 0) - tauschgewinn(spiel, feld)
      spiel.undo()
      return Math.max(0, gewinn)
    } catch {
      // Diese Figur darf nicht schlagen, z. B. weil sie gefesselt ist.
    }
  }
  return 0
}

/** Kopie der Stellung mit der gewünschten Seite am Zug. null, wenn das nicht geht (Schach). */
export function mitZugrecht(spiel: Chess, farbe: Color): Chess | null {
  const kopie = new Chess(spiel.fen())
  if (kopie.turn() === farbe) return kopie
  try {
    return kopie.setTurn(farbe) ? kopie : null
  } catch {
    return null
  }
}

export interface Beute {
  feld: Square
  figur: PieceSymbol
  gewinn: number
}

/** Alle Figuren des Gegners, die `farbe` mit Gewinn schlagen könnte, wenn sie am Zug wäre. */
export function beute(spiel: Chess, farbe: Color): Beute[] {
  const brett = mitZugrecht(spiel, farbe)
  if (!brett) return []
  const liste: Beute[] = []
  for (const f of brett.board().flat()) {
    if (!f || f.color === farbe || f.type === 'k') continue
    if (brett.attackers(f.square, farbe).length === 0) continue
    const gewinn = tauschgewinn(brett, f.square)
    if (gewinn > 0) liste.push({ feld: f.square, figur: f.type, gewinn })
  }
  return liste.sort((a, b) => b.gewinn - a.gewinn)
}

/**
 * Wie `beute`, aber ohne Zugrecht zu prüfen. Nötig, wenn der Gegner gerade im Schach steht:
 * Dann lässt sich „ich wäre noch einmal am Zug“ nicht durchspielen. Fesselungen bleiben unberücksichtigt.
 */
export function beuteTrotzSchach(spiel: Chess, farbe: Color): Beute[] {
  const gegner: Color = farbe === 'w' ? 'b' : 'w'
  const holen = (brett: Chess, feld: Square, seite: Color): number => {
    const ziel = brett.get(feld)
    if (!ziel) return 0
    const angreifer = brett.attackers(feld, seite)
      .map((f) => ({ f, typ: brett.get(f)?.type ?? 'k' }))
      .sort((a, b) => WERT[a.typ] - WERT[b.typ])[0]
    if (!angreifer) return 0
    const andere: Color = seite === 'w' ? 'b' : 'w'
    // Der König darf nur auf ein ungedecktes Feld schlagen.
    if (angreifer.typ === 'k' && brett.attackers(feld, andere).length > 0) return 0
    brett.remove(angreifer.f)
    brett.remove(feld)
    brett.put({ type: angreifer.typ, color: seite }, feld)
    return Math.max(0, WERT[ziel.type] - holen(brett, feld, andere))
  }
  return spiel.board().flat()
    .filter((f) => f !== null && f.color === gegner && f.type !== 'k')
    .map((f) => ({ feld: f!.square, figur: f!.type, gewinn: holen(new Chess(spiel.fen()), f!.square, farbe) }))
    .filter((b) => b.gewinn > 0)
    .sort((a, b) => b.gewinn - a.gewinn)
}

type Bestand = Record<'p' | 'n' | 'b' | 'r' | 'q', number>

function bestand(spiel: Chess, farbe: Color): Bestand {
  const b: Bestand = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  for (const f of spiel.board().flat()) if (f && f.color === farbe && f.type !== 'k') b[f.type]++
  return b
}

const ARTEN = ['q', 'r', 'b', 'n', 'p'] as const

export interface Bilanz {
  /** Materialgewinn aus Sicht von `farbe` in Bauernwerten (negativ = Verlust). */
  wert: number
  /** Änderung je Figurenart: eigene Figuren minus gegnerische Figuren. */
  arten: Bestand
  /** Index des Halbzugs, nach dem gezählt wurde. Fehlt, wenn keine Stelle ruhig war. */
  bis?: number
}

/**
 * Materialbilanz einer Zugfolge aus Sicht von `farbe`. Gezählt wird an der letzten ruhigen
 * Stelle, damit ein Abtausch nicht mitten im Schlagen abgeschnitten wird.
 */
export function materialbilanz(fen: string, zuege: string[], farbe: Color, maximal = 10): Bilanz {
  const spiel = new Chess(fen)
  const gegner: Color = farbe === 'w' ? 'b' : 'w'
  const start = { ich: bestand(spiel, farbe), er: bestand(spiel, gegner) }
  const nichts: Bilanz = { wert: 0, arten: { p: 0, n: 0, b: 0, r: 0, q: 0 } }
  let ruhig = nichts
  for (let i = 0; i < Math.min(zuege.length, maximal); i++) {
    const zug = spieleUci(spiel, zuege[i])
    if (!zug) break
    // Ruhig ist die Stellung, wenn auf dem Zielfeld nichts mehr zu holen ist.
    if (tauschgewinn(new Chess(spiel.fen()), zug.to) > 0) continue
    const ich = bestand(spiel, farbe)
    const er = bestand(spiel, gegner)
    const arten = { ...nichts.arten }
    let wert = 0
    for (const a of ARTEN) {
      arten[a] = ich[a] - start.ich[a] - (er[a] - start.er[a])
      wert += arten[a] * WERT[a]
    }
    ruhig = { wert, arten, bis: i }
  }
  return ruhig
}

/** Läufer und Springer sind etwa gleich viel wert: Steht einer gegen den anderen, hebt sich das auf. */
export function ohneLeichtfigurentausch(arten: Bestand): Bestand {
  if (arten.n * arten.b >= 0) return arten
  const paare = Math.min(Math.abs(arten.n), Math.abs(arten.b))
  return { ...arten, n: arten.n - Math.sign(arten.n) * paare, b: arten.b - Math.sign(arten.b) * paare }
}

/** Für „gewinnst du …“ und „verlierst du …“: nennt auch den Gegenwert, z. B. „einen Springer für zwei Bauern“. */
export function tauschText(roh: Bestand): string {
  const arten = ohneLeichtfigurentausch(roh)
  const plus = ARTEN.filter((a) => arten[a] > 0)
  const minus = ARTEN.filter((a) => arten[a] < 0)
  if (plus.length !== 1 || minus.length !== 1 || materialText(arten).startsWith('die Qualität')) return materialText(arten)
  return `${anzahl(plus[0], arten[plus[0]])} für ${anzahl(minus[0], -arten[minus[0]])}`
}

/** Beschreibt Material: „einen Springer“, „die Qualität“, „zwei Bauern“. Positiv gezählt. */
export function materialText(roh: Bestand): string {
  const arten = ohneLeichtfigurentausch(roh)
  const plus = ARTEN.filter((a) => arten[a] > 0)
  const minus = ARTEN.filter((a) => arten[a] < 0)
  const wert = ARTEN.reduce((s, a) => s + arten[a] * WERT[a], 0)
  if (minus.length === 0 && plus.length === 1) return anzahl(plus[0], arten[plus[0]])
  if (minus.length === 0 && plus.length === 2 && arten[plus[0]] === 1) {
    return `${EINEN[plus[0]]} und ${anzahl(plus[1], arten[plus[1]])}`
  }
  const leicht = arten.n + arten.b
  if (arten.r === 1 && leicht === -1 && arten.q === 0 && arten.p === 0) return 'die Qualität (Turm gegen Leichtfigur)'
  return wert === 1 ? 'Material im Wert eines Bauern' : `Material im Wert von etwa ${wert} Bauern`
}

/** Kehrt eine Bilanz um, damit Verluste positiv gezählt werden. */
export function umgekehrt(arten: Bestand): Bestand {
  return { p: -arten.p, n: -arten.n, b: -arten.b, r: -arten.r, q: -arten.q }
}

/** Differenz zweier Bilanzen (a minus b). */
export function differenz(a: Bilanz, b: Bilanz): Bilanz {
  const arten = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  for (const k of ARTEN) arten[k] = a.arten[k] - b.arten[k]
  return { wert: a.wert - b.wert, arten }
}

const REIHENFOLGE: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p']

/** Überzählige Figuren einer Seite und ihr Vorsprung in Bauernwerten (0, wenn sie nicht vorn liegt). */
export function vorsprung(fen: string, farbe: Color): { figuren: PieceSymbol[]; wert: number } {
  const brett = fen.split(' ')[0]
  const zahl = (figur: PieceSymbol, f: Color) => brett.split(f === 'w' ? figur.toUpperCase() : figur).length - 1
  const gegner: Color = farbe === 'w' ? 'b' : 'w'
  let wert = 0
  const figuren: PieceSymbol[] = []
  for (const f of REIHENFOLGE) {
    const mehr = zahl(f, farbe) - zahl(f, gegner)
    wert += mehr * WERT[f]
    for (let i = 0; i < mehr; i++) figuren.push(f)
  }
  return { figuren, wert: Math.max(0, wert) }
}
