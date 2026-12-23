// Kurze Mattkombinationen, bei denen jeder eigene Zug Schach gibt. Vollständig durchgerechnet und
// ohne Engine, damit der Coach belegen kann, warum man ein Opfer nicht annehmen darf.
import { Chess, type Move } from 'chess.js'

/** Der erste Zug eines erzwungenen Matts in höchstens `tiefe` Zügen, nur mit Schachgeboten. */
function suche(spiel: Chess, tiefe: number): Move | null {
  const schachs = spiel.moves({ verbose: true }).filter((z) => /[+#]$/.test(z.san))
  const sofort = schachs.find((z) => z.san.endsWith('#'))
  if (sofort || tiefe <= 1) return sofort ?? null
  return schachs.find((z) => new Chess(z.after).moves({ verbose: true }).every((antwort) => suche(new Chess(antwort.after), tiefe - 1))) ?? null
}

export function mattMitSchach(fen: string, hoechstens = 2): { zug: Move; in: number } | null {
  const spiel = new Chess(fen)
  for (let tiefe = 1; tiefe <= hoechstens; tiefe++) {
    const zug = suche(spiel, tiefe)
    if (zug) return { zug, in: tiefe }
  }
  return null
}
