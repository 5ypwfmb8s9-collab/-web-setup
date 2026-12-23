// Ein Lauf im Aufgaben-Sturm als reine Funktionen. Die Uhr ist ein Zeitpunkt, kein Zähler:
// So geht sie auch dann richtig, wenn das Handy zwischendurch Pause macht.
import { Chess, type Move } from 'chess.js'
import { spieleUci } from '../game/notation'
import { pruefeZug, type Raetsel } from './aufgaben'
import { DAUER_MS, STRAFE_MS, bonusSekunden } from './sturm'

export interface Sturmlauf {
  folge: Raetsel[]
  /** Aktuelle Aufgabe in der Folge. */
  nr: number
  /** Gespielte Züge der aktuellen Aufgabe, der erste gehört dem Gegner. */
  zuege: Move[]
  /** Zeitpunkt, an dem die Zeit abläuft. */
  bis: number
  /** Richtige Züge in Folge. */
  serie: number
  besteSerie: number
  verlauf: { r: Raetsel; richtig: boolean }[]
  /** Letzte Zeitgutschrift oder Strafe, mit laufender Nummer für die Anzeige. */
  zeit: { sekunden: number; nr: number } | null
}

export function starteSturm(folge: Raetsel[], jetzt: number): Sturmlauf {
  return { folge, nr: 0, zuege: [], bis: jetzt + DAUER_MS, serie: 0, besteSerie: 0, verlauf: [], zeit: null }
}

export const raetselJetzt = (s: Sturmlauf): Raetsel | undefined => s.folge[s.nr]
export const fenJetzt = (s: Sturmlauf): string => s.zuege.at(-1)?.after ?? raetselJetzt(s)?.fen ?? ''
/** Zu Beginn und nach jedem eigenen Zug ist der Gegner dran. */
export const spielerDran = (s: Sturmlauf): boolean => s.zuege.length % 2 === 1
export const punkte = (s: Sturmlauf): number => s.verlauf.filter((v) => v.richtig).length
export const vorbei = (s: Sturmlauf, jetzt: number): boolean => jetzt >= s.bis || !raetselJetzt(s)

export function gegnerzug(s: Sturmlauf): Sturmlauf {
  const r = raetselJetzt(s)
  if (!r || spielerDran(s)) return s
  const zug = spieleUci(new Chess(fenJetzt(s)), r.zuege[s.zuege.length])
  return zug ? { ...s, zuege: [...s.zuege, zug] } : s
}

function naechste(s: Sturmlauf, richtig: boolean): Sturmlauf {
  return { ...s, nr: s.nr + 1, zuege: [], verlauf: [...s.verlauf, { r: s.folge[s.nr], richtig }] }
}

const mitZeit = (s: Sturmlauf, sekunden: number): Sturmlauf => ({
  ...s, bis: s.bis + sekunden * 1000, zeit: { sekunden, nr: (s.zeit?.nr ?? 0) + 1 },
})

/** Ein Zug des Spielers. Falsch kostet Zeit und beendet die Aufgabe, richtig verlängert die Serie. */
export function eigenerZug(s: Sturmlauf, uci: string): { lauf: Sturmlauf; zug: Move; ausgang: 'weiter' | 'geloest' | 'falsch' } | null {
  const r = raetselJetzt(s)
  if (!r || !spielerDran(s)) return null
  const fen = fenJetzt(s)
  const zug = spieleUci(new Chess(fen), uci)
  if (!zug) return null
  const urteil = pruefeZug(r, fen, s.zuege.length, uci)
  if (urteil === 'falsch') return { lauf: mitZeit({ ...naechste(s, false), serie: 0 }, -STRAFE_MS / 1000), zug, ausgang: 'falsch' }
  const serie = s.serie + 1
  const zuege = [...s.zuege, zug]
  const geloest = urteil === 'matt' || zuege.length >= r.zuege.length
  let lauf: Sturmlauf = { ...s, zuege, serie, besteSerie: Math.max(s.besteSerie, serie) }
  if (geloest) lauf = naechste(lauf, true)
  const bonus = bonusSekunden(serie)
  if (bonus > 0) lauf = mitZeit(lauf, bonus)
  return { lauf, zug, ausgang: geloest ? 'geloest' : 'weiter' }
}
