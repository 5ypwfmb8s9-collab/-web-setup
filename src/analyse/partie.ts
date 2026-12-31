// Partie-Analyse: Bewertungskurve, Genauigkeit und die wichtigsten eigenen Fehler.
// Die Engine wird als Parameter übergeben, damit die Auswertung ohne Worker testbar ist.
import { Chess, type Move } from 'chess.js'
import type { Ergebnis } from '../engine/EngineClient'
import { gewinnVon, genauigkeitPartie } from '../engine/gewinn'
import { spieleUci } from '../game/notation'
import { beurteile, SCHLECHT, type Zugurteil } from '../coach/einstufung'
import type { Nachpruefung } from '../aufbau/eigene'

/** Bewertet die Stellung nach den ersten `halbzug` Zügen. null, wenn die Engine ausfällt. */
export type Auswerter = (halbzug: number, fen: string) => Promise<Ergebnis | null>

/** Das Urteil über einen Zug, dazu Stellung und Schreibweise. */
export interface ZugAnalyse extends Zugurteil {
  halbzug: number
  /** Stellung vor dem Zug. */
  fen: string
  farbe: 'w' | 'b'
  uci: string
  san: string
}

/** Steigt, wenn sich die Bewertung der Züge ändert. Ältere Auswertungen werden dann neu gerechnet. */
export const FASSUNG = 3

export interface PartieAnalyse {
  fassung?: number
  /** Gewinnchance von Weiß in Prozent, vor dem ersten Zug und nach jedem Halbzug. */
  kurve: number[]
  zuege: ZugAnalyse[]
  genauigkeit: { w: number; b: number }
  /** Die drei teuersten Fehler der eigenen Seite, der schlimmste zuerst. */
  fehler: number[]
  /** Mögliche Königsangriffe. Fehlt bei älteren Auswertungen und wenn man die Seite vorher verlassen hat. Dann kommt es nach. */
  nachpruefung?: Nachpruefung
}

export async function analysierePartie(
  uciZuege: string[],
  auswerter: Auswerter,
  optionen: {
    farbe?: 'w' | 'b'
    /** Die ersten Halbzüge gehörten zur Eröffnung, nach der die Partie begonnen hat. Fehler und Genauigkeit zählen erst danach. */
    vorgabe?: number
    fortschritt?: (erledigt: number, gesamt: number) => void
    abbruch?: () => boolean
    theorie?: (fenVorher: string, fenNachher: string) => string | null
  } = {},
): Promise<PartieAnalyse | null> {
  const { farbe = 'w', vorgabe = 0 } = optionen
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
    if (!zuEnde && !ergebnis?.varianten[0]) throw new Error('Die Engine hat nicht geantwortet.')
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
    const davor = roh[i - 1]?.varianten[0]
    const u = beurteile({
      fenVorher: z.before, uci: uciZuege[i], vorher: roh[i]!, nachher: roh[i + 1], vorzug: zuege[i - 1],
      theorie: optionen.theorie?.(z.before, z.after),
      gewinnDavor: davor ? 100 - gewinnVon(davor) : undefined,
    })
    if (!u) throw new Error('Die Engine hat nicht geantwortet.')
    return { ...u, halbzug: i, fen: z.before, farbe: z.color, uci: uciZuege[i], san: z.san, besteFolge: u.besteFolge.slice(0, 10), folge: u.folge.slice(0, 8) }
  })

  const fehler = analyse
    .filter((z) => z.halbzug >= vorgabe && z.farbe === farbe && SCHLECHT.includes(z.bewertung) && z.bestzug)
    .sort((a, b) => b.verlust - a.verlust)
    .slice(0, 3)
    .map((z) => z.halbzug)

  return { fassung: FASSUNG, kurve, zuege: analyse, genauigkeit: genauigkeitPartie(kurve.slice(vorgabe), vorgabe % 2 === 0 ? 'w' : 'b'), fehler }
}
