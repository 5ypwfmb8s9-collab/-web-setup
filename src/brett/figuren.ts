import type { Color, PieceSymbol } from 'chess.js'

/** Bilddatei einer Figur, z. B. „wk“ für den weißen König. */
export function figurBild(farbe: Color, art: PieceSymbol): string {
  return `${import.meta.env.BASE_URL}pieces/${farbe}${art}.svg`
}

/** Klasse für Figuren ohne Feld dahinter. Schwarze gingen auf dem dunklen Grund der App sonst unter. */
export const freistehend = (farbe: Color): string => (farbe === 'b' ? 'figur-frei' : '')

/** Lädt alle Figuren vor, damit das erste Brett sofort vollständig ist. */
export function figurenVorladen(): void {
  for (const farbe of ['w', 'b'] as const) {
    for (const art of ['p', 'n', 'b', 'r', 'q', 'k'] as const) new Image().src = figurBild(farbe, art)
  }
}
