// Partie-Analyse: Bewertungskurve, Genauigkeit und die drei wichtigsten Fehler.
// Der Motor wird als Parameter übergeben, damit die Auswertung ohne Worker testbar ist.
import { Chess } from 'chess.js'
import { bewertungInCp, type Analysezeile } from '../engine/uci'
import { klassifiziere, type Bewertung } from '../coach/coach'

export interface StellungsAuswertung {
  bestzug: string | null
  info: Analysezeile | null
}

export type Auswerter = (fen: string) => Promise<StellungsAuswertung | null>

export interface ZugBewertung {
  /** Nummer des Halbzugs, beginnend bei 0. */
  halbzug: number
  fen: string
  farbe: 'w' | 'b'
  gespielt: string
  bestzug: string | null
  verlustCp: number
  bewertung: Bewertung
}

export interface PartieAnalyse {
  /** Bewertung nach jedem Halbzug in Bauern, aus Sicht von Weiß. Der erste Wert ist die Startstellung. */
  kurve: number[]
  zuege: ZugBewertung[]
  /** Vereinfachte Genauigkeit je Seite, 0 bis 100. */
  genauigkeit: { w: number; b: number }
  /** Die drei größten Fehler von Weiß (dir), mindestens 100 Centipawn Verlust. */
  fehler: ZugBewertung[]
}

/** Genauigkeit aus dem durchschnittlichen Verlust in Centipawn. Vereinfachte Näherung, kein offizieller Wert. */
export function genauigkeitAusVerlust(durchschnittCp: number): number {
  const wert = 103.1668 * Math.exp(-0.04354 * durchschnittCp) - 3.1668
  return Math.max(0, Math.min(100, Math.round(wert * 10) / 10))
}

export async function analysierePartie(
  uciZuege: string[],
  auswerter: Auswerter,
  fortschritt?: (erledigt: number, gesamt: number) => void,
): Promise<PartieAnalyse> {
  const spiel = new Chess()
  const fens: string[] = [spiel.fen()]
  const farben: ('w' | 'b')[] = []
  for (const uci of uciZuege) {
    farben.push(spiel.turn())
    spiel.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] } as never)
    fens.push(spiel.fen())
  }

  const gesamt = fens.length
  const roh: (StellungsAuswertung | null)[] = []
  for (let i = 0; i < gesamt; i++) {
    roh.push(await auswerter(fens[i]))
    fortschritt?.(i + 1, gesamt)
  }

  // Bewertung aus Sicht der Seite am Zug, in Centipawn
  const amZug = (i: number) => {
    const info = roh[i]?.info
    return info ? bewertungInCp(info) : 0
  }
  const kurve = fens.map((fen, i) => {
    const wert = amZug(i)
    return (fen.split(' ')[1] === 'w' ? wert : -wert) / 100
  })

  const zuege: ZugBewertung[] = []
  for (let i = 0; i < uciZuege.length; i++) {
    const farbe = farben[i]
    const uci = uciZuege[i]
    const best = amZug(i)
    const gespielt = -amZug(i + 1)
    const bestzug = roh[i]?.bestzug ?? null
    const verlustCp = bestzug === uci ? 0 : Math.max(0, best - gespielt)
    zuege.push({
      halbzug: i,
      fen: fens[i],
      farbe,
      gespielt: uci,
      bestzug,
      verlustCp,
      bewertung: klassifiziere(verlustCp, bestzug === uci),
    })
  }

  const genauigkeit = (farbe: 'w' | 'b') => {
    const liste = zuege.filter((z) => z.farbe === farbe)
    if (liste.length === 0) return 100
    const mittel = liste.reduce((s, z) => s + z.verlustCp, 0) / liste.length
    return genauigkeitAusVerlust(mittel)
  }

  const fehler = zuege
    .filter((z) => z.farbe === 'w' && z.verlustCp >= 100)
    .sort((a, b) => b.verlustCp - a.verlustCp)
    .slice(0, 3)

  return { kurve, zuege, genauigkeit: { w: genauigkeit('w'), b: genauigkeit('b') }, fehler }
}
