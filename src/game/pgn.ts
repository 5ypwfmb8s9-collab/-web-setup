// PGN-Export einer Partie. Die Ergebnisse folgen den Spielregeln von chess.js.
import type { Move } from 'chess.js'
import { baueSpiel, spielende } from './rules'

function datumPgn(datum: Date): string {
  const j = datum.getFullYear()
  const m = String(datum.getMonth() + 1).padStart(2, '0')
  const t = String(datum.getDate()).padStart(2, '0')
  return `${j}.${m}.${t}`
}

export interface PgnAngaben {
  stufe: string
  datum?: Date
  /** Farbe des Spielers. */
  farbe?: 'w' | 'b'
  /** Der Spieler hat aufgegeben. */
  aufgegeben?: boolean
}

/** Erstellt das PGN einer Partie aus der Zugliste. */
export function erstellePgn(verlauf: Move[], { stufe, datum = new Date(), farbe = 'w', aufgegeben }: PgnAngaben): string {
  const spiel = baueSpiel(verlauf)
  const ende = spielende(spiel)
  let ergebnis = '*'
  if (ende.ende && ende.ergebnis === 'matt') {
    ergebnis = spiel.turn() === 'w' ? '0-1' : '1-0'
  } else if (ende.ende) {
    ergebnis = '1/2-1/2'
  } else if (aufgegeben) {
    ergebnis = farbe === 'w' ? '0-1' : '1-0'
  }
  const gegner = `Stockfish (${stufe})`
  spiel.setHeader('Event', 'Zentrum-Training')
  spiel.setHeader('Site', 'Zentrum')
  spiel.setHeader('Date', datumPgn(datum))
  spiel.setHeader('White', farbe === 'w' ? 'Du' : gegner)
  spiel.setHeader('Black', farbe === 'w' ? gegner : 'Du')
  spiel.setHeader('Result', ergebnis)
  return spiel.pgn()
}
