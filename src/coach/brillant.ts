// Erkennung von Brillant-Zügen (Opfer, der sich lohnt). Das ist eine Näherung:
// Ein Opfer gilt als lohnend, wenn die Seite in den ersten vier Halbzügen der besten Fortsetzung
// mindestens drei Bauern-Werte an Material verliert, die Stellung aber noch nicht verloren ist.
import { Chess } from 'chess.js'

const WERT: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }

/** Material einer Seite in Bauern-Werten (ohne König). */
export function materialFuer(fen: string, farbe: 'w' | 'b'): number {
  const brett = new Chess(fen).board().flat()
  return brett.reduce((summe, f) => (f && f.color === farbe && f.type !== 'k' ? summe + WERT[f.type] : summe), 0)
}

/** Ist der beste Zug ein lohnendes Opfer? Die Hauptvariante muss mindestens vier Halbzüge lang sein. */
export function istBrillant(vorher: Chess, hauptvariante: string[]): boolean {
  const spiel = new Chess(vorher.fen())
  const farbe = spiel.turn()
  const start = materialFuer(spiel.fen(), farbe)
  let halbzuege = 0
  for (const uci of hauptvariante.slice(0, 4)) {
    const zug = spiel
      .moves({ verbose: true })
      .find((z) => z.from + z.to + (z.promotion ?? '') === uci)
    if (!zug) break
    spiel.move({ from: zug.from, to: zug.to, promotion: zug.promotion } as never)
    halbzuege++
  }
  if (halbzuege < 4) return false
  if (spiel.isCheckmate()) return false
  return start - materialFuer(spiel.fen(), farbe) >= 3
}
