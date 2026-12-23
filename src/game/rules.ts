// Alle Schachregeln laufen über chess.js. Die Partie wird aus der Zugliste neu aufgebaut,
// damit Stellungswiederholung und Zug zurück korrekt funktionieren.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'

export type Umwandlung = 'q' | 'r' | 'b' | 'n'

export const STARTSTELLUNG = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Baut eine Partie aus einer Zugliste (Verlauf) auf. */
export function baueSpiel(verlauf: Move[]): Chess {
  const spiel = new Chess()
  for (const z of verlauf) {
    spiel.move({ from: z.from, to: z.to, promotion: z.promotion })
  }
  return spiel
}

/** Alle legalen Zielfelder einer Figur auf dem gewählten Feld. */
export function zielfelder(spiel: Chess, von: Square): Square[] {
  return spiel
    .moves({ square: von, verbose: true })
    .map((z) => z.to)
}

/** Prüft, ob der Zug legal ist und ob eine Umwandlung nötig ist. */
export function zugPruefen(
  spiel: Chess,
  von: Square,
  nach: Square,
): { legal: boolean; umwandlungNoetig: boolean } {
  const kandidaten = spiel
    .moves({ verbose: true })
    .filter((z) => z.from === von && z.to === nach)
  return {
    legal: kandidaten.length > 0,
    umwandlungNoetig: kandidaten.some((z) => z.promotion !== undefined),
  }
}

/** Führt einen legalen Zug aus. Gibt null zurück, wenn er nicht erlaubt ist. */
export function zugAusfuehren(
  spiel: Chess,
  von: Square,
  nach: Square,
  umwandlung?: Umwandlung,
): Move | null {
  const { legal, umwandlungNoetig } = zugPruefen(spiel, von, nach)
  if (!legal) return null
  if (umwandlungNoetig && !umwandlung) return null
  try {
    return spiel.move({ from: von, to: nach, promotion: umwandlung })
  } catch {
    return null
  }
}

export type Spielende =
  | { ende: false }
  | { ende: true; ergebnis: 'matt' | 'remis'; text: string }

/** Erkennt das Spielende, inklusive aller Remisregeln. */
export function spielende(spiel: Chess): Spielende {
  if (spiel.isCheckmate()) {
    const gewinner = spiel.turn() === 'w' ? 'Schwarz' : 'Weiß'
    return { ende: true, ergebnis: 'matt', text: `Schachmatt, ${gewinner} gewinnt.` }
  }
  if (spiel.isStalemate()) {
    return { ende: true, ergebnis: 'remis', text: 'Patt, also Remis.' }
  }
  if (spiel.isInsufficientMaterial()) {
    return { ende: true, ergebnis: 'remis', text: 'Remis durch unzureichendes Material.' }
  }
  if (spiel.isThreefoldRepetition()) {
    return { ende: true, ergebnis: 'remis', text: 'Remis durch dreifache Stellungswiederholung.' }
  }
  if (spiel.isDraw()) {
    return { ende: true, ergebnis: 'remis', text: 'Remis durch die 50-Züge-Regel.' }
  }
  return { ende: false }
}

/** Deutsche Namen der Figuren für Texte. */
export const FIGURNAMEN: Record<PieceSymbol, string> = {
  p: 'Bauer',
  n: 'Springer',
  b: 'Läufer',
  r: 'Turm',
  q: 'Dame',
  k: 'König',
}

/** Wert einer Figur in Bauerneinheiten (für Texte und Coach). */
export const FIGURWERT: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
}

/** Figur im Akkusativ mit Artikel, z. B. "einen Bauern". */
export const FIGUR_AKK: Record<PieceSymbol, string> = {
  p: 'einen Bauern',
  n: 'einen Springer',
  b: 'einen Läufer',
  r: 'einen Turm',
  q: 'eine Dame',
  k: 'einen König',
}

/** Figur im Akkusativ mit Possessivpronomen "dein", z. B. "deinen Bauern". */
export const DEINE_FIGUR_AKK: Record<PieceSymbol, string> = {
  p: 'deinen Bauern',
  n: 'deinen Springer',
  b: 'deinen Läufer',
  r: 'deinen Turm',
  q: 'deine Dame',
  k: 'deinen König',
}
