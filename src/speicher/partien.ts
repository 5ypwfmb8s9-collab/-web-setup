// Gespielte Partien lesen und speichern.
import type { Leistung } from '../analyse/elo'
import type { PartieAnalyse } from '../analyse/partie'
import { lese } from './db'
import { alleMitOffenen, offene, sichere } from './kopie'

export interface GespeichertePartie {
  id: string
  datum: string
  /** Name der Spielstärke, z. B. „Mittel“. */
  stufe: string
  uci: string[]
  /** So viele Halbzüge gehörten zur Eröffnung, nach der die Partie begonnen hat. Fehlt bei älteren Partien. */
  vorgabe?: number
  pgn: string
  /** Seit der neuen Oberfläche: Farbe des Spielers und Ergebnis. Ältere Partien haben das nicht. */
  farbe?: 'w' | 'b'
  ergebnis?: 'sieg' | 'niederlage' | 'remis'
  text?: string
  /** Grundlage der Elo-Einschätzung. Fehlt bei älteren Partien. */
  leistung?: Leistung
  auswertung?: PartieAnalyse
}

export function partieMerken(p: GespeichertePartie): Promise<unknown> {
  return sichere('partien', p)
}

export function partieLesen(id: string): Promise<GespeichertePartie | undefined> {
  const offen = offene<GespeichertePartie>('partien').find((p) => p.id === id)
  return offen ? Promise.resolve(offen) : lese<GespeichertePartie>('partien', id).catch(() => undefined)
}

/** Alle Partien. Scheitert, wenn die Datenbank nicht antwortet. */
export const allePartien = () => alleMitOffenen<GespeichertePartie>('partien')

/** Alle Partien, die neueste zuerst. Streikt die Datenbank, wenigstens die noch nicht bestätigten. */
export function partienLesen(): Promise<GespeichertePartie[]> {
  return allePartien()
    .catch(() => offene<GespeichertePartie>('partien'))
    .then((p) => p.sort((a, b) => b.datum.localeCompare(a.datum)))
}
