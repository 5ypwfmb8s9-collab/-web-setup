// Warum ist ein Versuch falsch? Stockfish prüft die Stellung vor und nach dem Zug,
// daraus entsteht derselbe Coach-Text wie in der Partie – ohne die Lösung zu verraten.
import type { Move } from 'chess.js'
import { SCHLECHT, beurteile, type Zugurteil } from '../coach/einstufung'
import type { Niveau } from '../coach/niveau'
import { textZumZug } from '../coach/texte'
import { analyseEngine } from '../engine/engines'
import type { Ergebnis } from '../engine/EngineClient'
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
  const nachher = await analyseEngine.suche({ fen: zug.after, optionen: { MultiPV: 1 }, ...NACHHER }).ergebnis
  return beurteile({ fenVorher: fen, uci: uciVon(zug), vorher, nachher })
}

/** Gründe in kurzen Sätzen. Leer, wenn Stockfish nicht verfügbar ist. */
export async function erklaereFehler(fen: string, zug: Move, niveau: Niveau): Promise<string[]> {
  const urteil = await beurteileVersuch(fen, zug)
  if (!urteil) return []
  if (!SCHLECHT.includes(urteil.bewertung)) return [`${sanDeutsch(zug.san)} ist spielbar, aber es gibt einen deutlich stärkeren Zug.`]
  return textZumZug(fen, uciVon(zug), urteil, { niveau }).warum
}
