// Elo-Einschätzung einer Partie. Sie fragt nicht, wer gewonnen hat, sondern wie viel Gewinnchance die
// eigenen Züge gekostet haben, und vergleicht das mit echten Partien von Lichess.
//
// Nachgemessen an 19.122 Spielerpartien (scripts/elo.mjs): Eine einzelne Partie schwankt stark. Deshalb
// zählen die früheren Partien mit. Nach etwa zehn Partien liegt der Schnitt meist auf 200 Punkte genau.
//
// Es zählen nur Züge, die der Spieler allein gefunden hat. Nimmt er einen zurück, zählt der erste Versuch.
import { eigeneWertungen, stammVon, type PartieZustand, type Wertung } from '../partie/steuerung'
import type { GespeichertePartie } from '../speicher/partien'
import { FASSUNG } from './partie'

/** So viel Gewinnchance (in Prozentpunkten) kostet ein Zug im Schnitt bei Spielern dieser Wertung, Rapid und klassisch. */
const KURVE: [elo: number, verlust: number][] = [
  [400, 9.85], [600, 8.58], [800, 7.48], [1000, 6.55], [1200, 5.74], [1400, 5.05], [1600, 4.45],
  [1800, 3.93], [2000, 3.48], [2200, 3.09], [2400, 2.75], [2600, 2.46], [2800, 2.2],
]
/** Die App rechnet Verluste etwas kleiner als Lichess, weil sie beide Züge in derselben Suche vergleicht. */
const ANGLEICH = 1.07
/** Mit weniger eigenen Zügen gibt es keine Einschätzung. */
export const MINDEST_ZUEGE = 8
/** So viel offene Züge wiegt das, was über den Spieler schon bekannt ist, in jeder neuen Partie mit. */
const VORWISSEN = 30
/** Vor der ersten Partie gilt ein Spieler mit etwa 1000 als Ausgangspunkt. */
const START_VERLUST = 6.55
/** So viele frühere Partien zählen mit. */
const FRUEHERE = 10

interface Summe {
  /** Verlust an Gewinnchance, jeder Zug nach Offenheit der Stellung gewichtet, und die Summe der Gewichte. */
  verlust: number
  gewicht: number
  zuege: number
}

/** Was von einer Partie für die Einschätzung bleibt: die Züge ohne Hilfe. */
export interface Leistung extends Summe {
  /** Alle Züge der Partie, wenn der Coach bei manchen geholfen hat. */
  alle?: Summe
}

export interface Einschaetzung {
  elo: number
  /** Ohne Hilfe blieben zu wenige Züge übrig. Die Zahl gilt dann für alle Züge und zählt nicht zum Schnitt. */
  mitHilfe: boolean
}

/** Bei Gleichstand zählt ein Zug voll, in einer entschiedenen Stellung kaum noch. */
const offenheit = (gewinn: number) => (gewinn * (100 - gewinn)) / 2500

export function leistungAus(zuege: Wertung[]): Summe {
  let verlust = 0
  let gewicht = 0
  for (const z of zuege) {
    const w = offenheit(z.gewinnVorher)
    verlust += w * z.verlust * ANGLEICH
    gewicht += w
  }
  return { verlust: Math.round(verlust * 100) / 100, gewicht: Math.round(gewicht * 100) / 100, zuege: zuege.length }
}

/** Leistung in der laufenden oder gerade beendeten Partie. */
export function leistungIn(z: PartieZustand): Leistung {
  const alle = eigeneWertungen(z, 0, false)
  const allein = eigeneWertungen(z, 0, true)
  const leistung = leistungAus([...allein, ...z.verworfen])
  return allein.length === alle.length ? leistung : { ...leistung, alle: leistungAus(alle) }
}

function eloZuVerlust(verlust: number): number {
  if (verlust >= KURVE[0][1]) return KURVE[0][0]
  for (let i = 1; i < KURVE.length; i++) {
    const [[e1, v1], [e2, v2]] = [KURVE[i - 1], KURVE[i]]
    if (verlust >= v2) return e1 + ((v1 - verlust) / (v1 - v2)) * (e2 - e1)
  }
  return KURVE[KURVE.length - 1][0]
}

/** `frueher`: die Partien davor ohne Hilfe. */
export function eloAus(l: Summe, frueher: Summe[]): number {
  const alte = frueher.slice(-FRUEHERE)
  const summe = (was: 'verlust' | 'gewicht') => alte.reduce((s, x) => s + x[was], 0)
  const bisher = (VORWISSEN * START_VERLUST + summe('verlust')) / (VORWISSEN + summe('gewicht'))
  return Math.round(eloZuVerlust((l.verlust + VORWISSEN * bisher) / (l.gewicht + VORWISSEN)) / 50) * 50
}

type Quelle = Pick<GespeichertePartie, 'id' | 'datum' | 'farbe' | 'vorgabe' | 'leistung' | 'auswertung'>

/** Ältere Partien haben noch keine gespeicherte Leistung. Wurden sie ausgewertet, lässt sie sich nachrechnen. */
function leistungVon(p: Quelle): Leistung | null {
  if (p.leistung) return p.leistung
  if (!p.farbe || p.auswertung?.fassung !== FASSUNG) return null
  return leistungAus(p.auswertung.zuege.filter((z) => z.farbe === p.farbe && z.halbzug >= (p.vorgabe ?? 0)))
}

/** Einschätzung zu jeder Partie, die lang genug war, in der Reihenfolge, in der sie gespielt wurden. */
export function einschaetzungen(partien: Quelle[]): Map<string, Einschaetzung> {
  const aus = new Map<string, Einschaetzung>()
  const frueher: Leistung[] = []
  for (const p of [...partien].sort((a, b) => a.datum.localeCompare(b.datum))) {
    const l = leistungVon(p)
    if (!l) continue
    // Wer nach dem Ende von einer früheren Stellung aus weiterspielt, kennt den Ausgang schon.
    const mitHilfe = l.zuege < MINDEST_ZUEGE || stammVon(p.id) !== p.id
    const zaehlt = mitHilfe ? (l.alle ?? l) : l
    if (zaehlt.zuege < MINDEST_ZUEGE) continue
    aus.set(p.id, { elo: eloAus(zaehlt, frueher), mitHilfe })
    if (!mitHilfe) frueher.push(l)
  }
  return aus
}

/** Schnitt der letzten Partien ohne Hilfe, null ohne eine solche Partie. */
export function eloSchnitt(alle: Map<string, Einschaetzung>): number | null {
  const letzte = [...alle.values()].filter((e) => !e.mitHilfe).slice(-FRUEHERE)
  if (letzte.length === 0) return null
  return Math.round(letzte.reduce((s, e) => s + e.elo, 0) / letzte.length / 50) * 50
}
