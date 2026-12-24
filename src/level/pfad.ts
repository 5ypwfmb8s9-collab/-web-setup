// Der Weg durch eine Welt: zehn Felder auf einem Brett mit fünf Spalten, jedes grenzt an das vorige.
// Jede Welt beginnt und endet in der Mitte, jede zweite ist gespiegelt.
import { JE_WELT } from './welten'

export const SPALTEN = 5
export const REIHEN = 6

const WEG: [number, number][] = [[2, 0], [1, 0], [1, 1], [1, 2], [2, 2], [3, 2], [3, 3], [3, 4], [2, 4], [2, 5]]

export interface Feldplatz {
  /** Spalte von links und Reihe von unten, beide ab 0. */
  spalte: number
  reihe: number
  hell: boolean
}

export function platzVon(welt: number, platz: number): Feldplatz {
  const [s, reihe] = WEG[(platz - 1) % JE_WELT]
  const spalte = welt % 2 === 0 ? s : SPALTEN - 1 - s
  // Wie auf dem Brett: Felder, die sich berühren, haben verschiedene Farben.
  return { spalte, reihe, hell: (spalte + reihe) % 2 === 1 }
}
