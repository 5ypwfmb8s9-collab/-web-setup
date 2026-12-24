// Warum ist ein Versuch falsch? Stockfish prüft die Stellung vor und nach dem Zug,
// daraus entsteht derselbe Coach-Text wie in der Partie – ohne die Lösung zu verraten.
import { Chess, type Move } from 'chess.js'
import { SCHLECHT, beurteile, sobaldFest, type Zugurteil } from '../coach/einstufung'
import type { Niveau } from '../coach/niveau'
import { textZumZug } from '../coach/texte'
import { analyseEngine } from '../engine/engines'
import type { Ergebnis, Suche } from '../engine/EngineClient'
import { sanDeutsch, uciVon } from '../game/notation'

const VORHER = { bedenkzeitMs: 900, tiefe: 18 }
const NACHHER = { bedenkzeitMs: 700, tiefe: 16 }

let vorbereitet: { fen: string; ergebnis: Promise<Ergebnis | null>; verwerfen: () => void } | null = null

/** Rechnet die Ausgangsstellung im Hintergrund vor, damit die Erklärung schnell da ist. */
export function bereiteVor(fen: string): Promise<Ergebnis | null> {
  if (vorbereitet?.fen === fen) return vorbereitet.ergebnis
  vorbereitet?.verwerfen()
  const suche = analyseEngine.suche({ fen, optionen: { MultiPV: 3 }, ...VORHER })
  vorbereitet = { fen, ergebnis: suche.ergebnis, verwerfen: suche.verwerfen }
  return suche.ergebnis
}

export function verwerfeVorbereitung(): void {
  vorbereitet?.verwerfen()
  vorbereitet = null
}

/** Wie gut ist dieser Zug in dieser Stellung? null, wenn Stockfish nicht verfügbar ist. */
export async function beurteileVersuch(fen: string, zug: Move): Promise<Zugurteil | null> {
  const vorher = await bereiteVor(fen)
  if (!vorher || vorher.varianten.length === 0) return null
  const uci = uciVon(zug)
  const urteil = (nachher: Ergebnis | null) => beurteile({ fenVorher: fen, uci, vorher, nachher })
  // Gehört der Versuch zu den berechneten Varianten, ist er dort schon bewertet.
  if (vorher.varianten.some((v) => v.pv[0] === uci) || new Chess(zug.after).isGameOver()) return urteil(null)
  const fest = sobaldFest(urteil)
  const suche: Suche = analyseEngine.suche({ fen: zug.after, optionen: { MultiPV: 1 }, ...NACHHER, beiStand: (stand) => { if (fest(stand)) suche.stoppen() } })
  const nachher = await suche.ergebnis
  // Fällt Stockfish mittendrin aus, gibt es kein Urteil statt eines geratenen.
  return nachher && urteil(nachher)
}

/** Gründe in kurzen Sätzen. Leer, wenn Stockfish nicht verfügbar ist. */
export async function erklaereFehler(fen: string, zug: Move, niveau: Niveau): Promise<string[]> {
  const urteil = await beurteileVersuch(fen, zug)
  if (!urteil) return []
  if (!SCHLECHT.includes(urteil.bewertung)) return [`${sanDeutsch(zug.san)} ist spielbar, aber es gibt einen deutlich stärkeren Zug.`]
  return textZumZug(fen, uciVon(zug), urteil, { niveau }).warum
}
