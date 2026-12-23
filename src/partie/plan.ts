// Der Plan zu einer Stellung der Partie. Er merkt sich das Ziel über die Züge hinweg, damit der
// Coach nicht bei jedem Zug etwas Neues vorschlägt.
import type { Move } from 'chess.js'
import { kurs, type Kurs } from '../coach/strategie'
import type { Ergebnis } from '../engine/EngineClient'
import { uciVon } from '../game/notation'

const MERKEN = 400
/** Zugfolge → Kennung des Ziels, das dort galt. */
const ziele = new Map<string, string>()

const folge = (zuege: Move[], n: number) => zuege.slice(0, n).map(uciVon).join(' ')

/** Der Kurs in der Stellung nach `zuege`, in der die lesende Person am Zug ist. */
export function planZu(fen: string, zuege: Move[], analyse: Pick<Ergebnis, 'varianten'>): Kurs | null {
  const n = zuege.length
  const hier = folge(zuege, n)
  // Rechnet Stockfish dieselbe Stellung tiefer, bleibt das Ziel, solange es weiter passt.
  const bisher = ziele.get(hier) ?? (n >= 2 ? ziele.get(folge(zuege, n - 2)) : undefined) ?? null
  const k = kurs(fen, analyse.varianten, zuege[n - 1] ?? null, bisher)
  const id = k?.ziel?.id ?? bisher
  if (id) {
    if (ziele.size >= MERKEN) ziele.clear()
    ziele.set(hier, id)
  }
  return k
}
