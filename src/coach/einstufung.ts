// Einstufung eines Zuges wie bei chess.com: Entscheidend ist, wie viel Gewinnchance er kostet,
// nicht wie viele Bauernwerte. So ist +9 statt +11 kein „Patzer“ mehr.
import { Chess, type Move } from 'chess.js'
import { gewinnVon } from '../engine/gewinn'
import type { Ergebnis } from '../engine/EngineClient'
import { findeUci, uciVon } from '../game/notation'
import { WERT, beute, tauschgewinn } from './material'

export type Bewertung =
  | 'brillant' | 'stark' | 'bester' | 'ausgezeichnet' | 'gut' | 'erzwungen' | 'ungenau' | 'fehler' | 'patzer'

export const SCHLECHT: Bewertung[] = ['ungenau', 'fehler', 'patzer']

/** Verlust an Gewinnchance in Prozentpunkten, aufgeteilt wie bei chess.com. */
export function stufeNachVerlust(verlust: number): Bewertung {
  if (verlust <= 2) return 'ausgezeichnet'
  if (verlust <= 5) return 'gut'
  if (verlust <= 10) return 'ungenau'
  if (verlust <= 20) return 'fehler'
  return 'patzer'
}

export interface Zugurteil {
  bewertung: Bewertung
  /** Gewinnchance der ziehenden Seite vor dem Zug (bei bestem Spiel) und danach, in Prozent. */
  gewinnVorher: number
  gewinnNachher: number
  verlust: number
  /** Bester Zug und seine Fortsetzung laut Stockfish. */
  bestzug: string | null
  besteFolge: string[]
  /** Fortsetzung nach dem gespielten Zug, beginnend mit der Antwort des Gegners. */
  folge: string[]
  /** Matt in n Zügen für die ziehende Seite: vorher möglich, nachher noch möglich (negativ: Gegner setzt matt). */
  mattVorher: number | null
  mattNachher: number | null
}

/** Bietet der Zug eine Figur an, die vorher nicht zu verlieren war? */
export function istOpfer(vorher: Chess, zug: Move): boolean {
  const nachher = new Chess(zug.after)
  if (nachher.isGameOver()) return false
  const gegner = nachher.turn()
  const erbeutet = zug.captured ? WERT[zug.captured] : 0
  const schonBedroht = new Map(beute(vorher, gegner).map((b) => [b.feld as string, b.gewinn]))
  return beute(nachher, gegner).some((b) => {
    if (b.figur === 'p') return false
    const vorherFeld = b.feld === zug.to ? zug.from : b.feld
    if ((schonBedroht.get(vorherFeld) ?? 0) >= b.gewinn) return false
    return b.gewinn - erbeutet >= 2
  })
}

export interface Eingabe {
  fenVorher: string
  uci: string
  /** Analyse vor dem Zug (Sicht der ziehenden Seite). */
  vorher: Ergebnis
  /** Analyse nach dem Zug (Sicht des Gegners). null, wenn die Partie zu Ende ist. */
  nachher: Ergebnis | null
  /** Zug davor, um Zurückschlagen zu erkennen. */
  vorzug?: { to: string; captured?: string } | null
}

export function beurteile({ fenVorher, uci, vorher, nachher, vorzug }: Eingabe): Zugurteil {
  const spiel = new Chess(fenVorher)
  const zug = findeUci(spiel, uci)
  if (!zug) throw new Error(`Der Zug ${uci} passt nicht zur Stellung.`)
  const danach = new Chess(zug.after)
  const bestzug = vorher.varianten[0]?.pv[0] ?? vorher.bestzug
  const beste = vorher.varianten[0]
  const gleicheSuche = vorher.varianten.find((v) => v.pv[0] === uci)
  const antwort = nachher?.varianten[0]

  const gewinnVorher = beste ? gewinnVon(beste) : 50
  let gewinnNachher: number
  let mattNachher: number | null = null
  if (danach.isCheckmate()) gewinnNachher = 100
  else if (danach.isGameOver()) gewinnNachher = 50
  else if (gleicheSuche) {
    // Beide Werte aus derselben Suche sind besser vergleichbar als zwei verschieden tiefe Suchen.
    gewinnNachher = gewinnVon(gleicheSuche)
    mattNachher = gleicheSuche.matt ?? null
  } else {
    gewinnNachher = antwort ? 100 - gewinnVon(antwort) : gewinnVorher
    mattNachher = antwort?.matt !== undefined ? -antwort.matt : null
  }

  const warBester = uci === bestzug || danach.isCheckmate()
  const verlust = warBester ? 0 : Math.max(0, gewinnVorher - gewinnNachher)
  const zweiter = vorher.varianten.find((v) => v.pv[0] !== uci)
  const zweitGewinn = zweiter ? gewinnVon(zweiter) : null
  const legale = spiel.moves().length

  let bewertung: Bewertung = warBester ? 'bester' : stufeNachVerlust(verlust)
  if (legale === 1) bewertung = 'erzwungen'
  else if (verlust <= 2 && gewinnNachher >= 50 && (zweitGewinn === null || zweitGewinn < 90) && istOpfer(spiel, zug)) {
    bewertung = 'brillant'
  } else if (
    warBester && !danach.isCheckmate() && zweitGewinn !== null && legale > 3 &&
    gewinnNachher - zweitGewinn >= 15 && gewinnNachher >= 35 &&
    !(vorzug?.captured && vorzug.to === zug.to) &&
    // Eine angegriffene Figur wegzuziehen ist naheliegend, nicht großartig.
    !beute(spiel, danach.turn()).some((b) => b.feld === zug.from) &&
    // Eine ungedeckte Figur einzusammeln ist richtig, aber keine besondere Leistung.
    !(zug.captured && WERT[zug.captured] >= 3 && tauschgewinn(new Chess(zug.after), zug.to) === 0)
  ) {
    bewertung = 'stark'
  }

  return {
    bewertung,
    gewinnVorher,
    gewinnNachher: warBester && !danach.isGameOver() ? gewinnVorher : gewinnNachher,
    verlust,
    bestzug,
    besteFolge: beste?.pv ?? [],
    folge: gleicheSuche && (!antwort || antwort.pv.length === 0) ? gleicheSuche.pv.slice(1) : (antwort?.pv ?? []),
    mattVorher: beste?.matt ?? null,
    mattNachher: danach.isCheckmate() ? 0 : mattNachher,
  }
}

/** Passt ein UCI-Zug zum Move-Objekt? */
export function istZug(z: Move, uci: string | null): boolean {
  return uciVon(z) === uci
}
