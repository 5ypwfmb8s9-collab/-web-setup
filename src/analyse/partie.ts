// Partie-Analyse: Bewertungskurve, Genauigkeit und die wichtigsten eigenen Fehler.
// Die Engine wird als Parameter übergeben, damit die Auswertung ohne Worker testbar ist.
import { Chess, type Move } from 'chess.js'
import type { Ergebnis } from '../engine/EngineClient'
import { gewinnVon, genauigkeitPartie } from '../engine/gewinn'
import { spieleUci } from '../game/notation'
import { beurteile, SCHLECHT, type Bewertung } from '../coach/einstufung'

/** Bewertet die Stellung nach den ersten `halbzug` Zügen. null, wenn die Engine ausfällt. */
export type Auswerter = (halbzug: number, fen: string) => Promise<Ergebnis | null>

export interface ZugAnalyse {
  halbzug: number
  /** Stellung vor dem Zug. */
  fen: string
  farbe: 'w' | 'b'
  uci: string
  san: string
  bestzug: string | null
  /** Verlorene Gewinnchance in Prozentpunkten. */
  verlust: number
  bewertung: Bewertung
  /** Beste Fortsetzung vor dem Zug und Antwort des Gegners danach. */
  besteFolge: string[]
  folge: string[]
  mattVorher: number | null
  mattNachher: number | null
  gewinnVorher: number
  gewinnNachher: number
}

export interface PartieAnalyse {
  /** Gewinnchance von Weiß in Prozent, vor dem ersten Zug und nach jedem Halbzug. */
  kurve: number[]
  zuege: ZugAnalyse[]
  genauigkeit: { w: number; b: number }
  /** Die drei teuersten Fehler der eigenen Seite, der schlimmste zuerst. */
  fehler: number[]
}

export async function analysierePartie(
  uciZuege: string[],
  auswerter: Auswerter,
  optionen: { farbe?: 'w' | 'b'; fortschritt?: (erledigt: number, gesamt: number) => void; abbruch?: () => boolean } = {},
): Promise<PartieAnalyse | null> {
  const farbe = optionen.farbe ?? 'w'
  const spiel = new Chess()
  const stellungen = [new Chess()]
  const zuege: Move[] = []
  for (const uci of uciZuege) {
    const z = spieleUci(spiel, uci)
    if (!z) throw new Error(`Der Zug ${uci} passt nicht zur Partie.`)
    zuege.push(z)
    stellungen.push(new Chess(z.after))
  }

  const roh: (Ergebnis | null)[] = []
  for (let i = 0; i < stellungen.length; i++) {
    if (optionen.abbruch?.()) return null
    const zuEnde = stellungen[i].isCheckmate() || stellungen[i].isStalemate() || stellungen[i].isInsufficientMaterial()
    const ergebnis = zuEnde ? null : await auswerter(i, stellungen[i].fen())
    if (!zuEnde && !ergebnis) throw new Error('Die Engine hat nicht geantwortet.')
    roh.push(ergebnis)
    optionen.fortschritt?.(i + 1, stellungen.length)
  }

  const kurve = stellungen.map((s, i) => {
    if (s.isCheckmate()) return s.turn() === 'w' ? 0 : 100
    const beste = roh[i]?.varianten[0]
    if (!beste) return 50
    const g = gewinnVon(beste)
    return s.turn() === 'w' ? g : 100 - g
  })

  const analyse: ZugAnalyse[] = zuege.map((z, i) => {
    const u = beurteile({ fenVorher: z.before, uci: uciZuege[i], vorher: roh[i]!, nachher: roh[i + 1], vorzug: zuege[i - 1] })
    return {
      halbzug: i, fen: z.before, farbe: z.color, uci: uciZuege[i], san: z.san, bestzug: u.bestzug,
      verlust: u.verlust, bewertung: u.bewertung, besteFolge: u.besteFolge.slice(0, 10), folge: u.folge.slice(0, 8),
      mattVorher: u.mattVorher, mattNachher: u.mattNachher, gewinnVorher: u.gewinnVorher, gewinnNachher: u.gewinnNachher,
    }
  })

  const fehler = analyse
    .filter((z) => z.farbe === farbe && SCHLECHT.includes(z.bewertung) && z.bestzug)
    .sort((a, b) => b.verlust - a.verlust)
    .slice(0, 3)
    .map((z) => z.halbzug)

  return { kurve, zuege: analyse, genauigkeit: genauigkeitPartie(kurve), fehler }
}
