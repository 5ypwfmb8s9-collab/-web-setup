// Gespielte Partien lesen und speichern.
import type { PartieAnalyse } from '../analyse/partie'
import { alle, lese, speichere } from './db'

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
  auswertung?: PartieAnalyse
}

export function partieMerken(p: GespeichertePartie): Promise<unknown> {
  return speichere('partien', p).catch(() => undefined)
}

export function partieLesen(id: string): Promise<GespeichertePartie | undefined> {
  return lese<GespeichertePartie>('partien', id).catch(() => undefined)
}

/** Alle Partien, die neueste zuerst. */
export function partienLesen(): Promise<GespeichertePartie[]> {
  return alle<GespeichertePartie>('partien')
    .then((p) => p.sort((a, b) => b.datum.localeCompare(a.datum)))
    .catch(() => [])
}
