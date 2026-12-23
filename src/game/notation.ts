// Züge finden und in deutscher Kurzschrift anzeigen (S, L, T, D, K).
// Intern und im PGN bleibt es bei der internationalen Schreibweise.
import type { Chess, Move, PieceSymbol, Square } from 'chess.js'

const BUCHSTABE: Record<string, string> = { N: 'S', B: 'L', R: 'T', Q: 'D' }

/** "Nf3" wird zu "Sf3", "exd8=Q+" zu "exd8=D+", "O-O" zu "0-0". */
export function sanDeutsch(san: string): string {
  return san.startsWith('O') ? san.replaceAll('O', '0') : san.replace(/[NBRQ]/g, (b) => BUCHSTABE[b])
}

/** Zug als UCI, z. B. "e2e4" oder "a7a8q". */
export function uciVon(z: { from: string; to: string; promotion?: string }): string {
  return z.from + z.to + (z.promotion ?? '')
}

/** Zerlegt einen UCI-Zug in seine Teile. */
export function teileUci(uci: string): { von: Square; nach: Square; umwandlung?: 'q' | 'r' | 'b' | 'n' } {
  const wahl = uci[4] as 'q' | 'r' | 'b' | 'n' | undefined
  return { von: uci.slice(0, 2) as Square, nach: uci.slice(2, 4) as Square, ...(wahl ? { umwandlung: wahl } : {}) }
}

/** Sucht einen legalen Zug in der Stellung, ohne ihn auszuführen. */
export function findeUci(spiel: Chess, uci: string): Move | null {
  const { von } = teileUci(uci)
  return spiel.moves({ square: von, verbose: true }).find((z) => uciVon(z) === uci) ?? null
}

/** Führt einen UCI-Zug aus. Gibt null zurück, wenn er in der Stellung nicht erlaubt ist. */
export function spieleUci(spiel: Chess, uci: string): Move | null {
  const { von, nach, umwandlung } = teileUci(uci)
  try {
    return spiel.move({ from: von, to: nach, ...(umwandlung ? { promotion: umwandlung } : {}) })
  } catch {
    return null
  }
}

/** Zugnummer vor einem Halbzug: "12." für Weiß, "12…" für Schwarz. */
export function zugNummer(halbzug: number, startNummer = 1, startFarbe: 'w' | 'b' = 'w'): string {
  const i = halbzug + (startFarbe === 'b' ? 1 : 0)
  return `${startNummer + Math.floor(i / 2)}${i % 2 === 0 ? '.' : '…'}`
}

/** Figur und Rest eines Zuges getrennt, damit die Anzeige ein Figurenbild zeigen kann. */
export function sanTeile(san: string): { figur: PieceSymbol; rest: string } {
  const erster = san[0]
  if (erster === 'O') return { figur: 'k', rest: sanDeutsch(san) }
  if ('NBRQK'.includes(erster)) return { figur: erster.toLowerCase() as PieceSymbol, rest: sanDeutsch(san.slice(1)) }
  return { figur: 'p', rest: sanDeutsch(san) }
}

const FIGUR_NAME: Record<PieceSymbol, string> = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' }

/** Zug in Worten, z. B. „Springer nach f3“ oder „Dame schlägt auf d5“. */
export function zugInWorten(zug: Move): string {
  if (zug.san.startsWith('O-O-O')) return 'Lange Rochade'
  if (zug.san.startsWith('O-O')) return 'Kurze Rochade'
  const kern = `${FIGUR_NAME[zug.piece]} ${zug.captured ? 'schlägt auf' : 'nach'} ${zug.to}`
  return zug.promotion ? `${kern}, wird ${FIGUR_NAME[zug.promotion]}` : kern
}

/** Zug und Erklärung hintereinander, ohne das Schlagen zweimal zu nennen: „Der Springer schlägt die Dame auf e2 …“. */
export function zugMitGrund(zug: Move, grund: string): { zug: string; grund: string } {
  if (zug.captured && !zug.promotion && /^(Schlägt (auf|den|die) |Gewinnt (den|die) \S+ auf )/.test(grund)) return { zug: `${zug.piece === 'q' ? 'Die' : 'Der'} ${FIGUR_NAME[zug.piece]}`, grund: grund[0].toLowerCase() + grund.slice(1) }
  return { zug: `${zugInWorten(zug)}.`, grund }
}

/** Zugfolge ab der Grundstellung, z. B. „1. e4 c5 2. Sf3“. Nummer und Zug bleiben beim Umbruch zusammen. */
export function zugfolge(sans: string[]): string {
  return sans.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}.\u00a0` : '') + sanDeutsch(san)).join(' ')
}
