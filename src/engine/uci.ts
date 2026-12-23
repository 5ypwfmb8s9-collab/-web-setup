// Reine Funktionen zum Lesen der UCI-Ausgabe von Stockfish. Ohne Worker testbar.

export interface Analysezeile {
  tiefe: number
  /** Bewertung in Centipawn aus Sicht der Seite am Zug. */
  cp?: number
  /** Matt in n Zügen aus Sicht der Seite am Zug (negativ = Seite am Zug wird matt gesetzt). */
  matt?: number
  /** Hauptvariante als UCI-Züge, z. B. ['e2e4', 'e7e5']. */
  pv: string[]
  /** Nummer der Variante bei MultiPV (1 = bester Zug). Fehlt bei einer einzigen Variante. */
  mehrfachNr?: number
}

/** Liest eine Zeile "info depth … score … pv …". Gibt null zurück, wenn sie nicht passt. */
export function leseInfo(zeile: string): Analysezeile | null {
  if (!zeile.startsWith('info ')) return null
  const teile = zeile.split(/\s+/)
  const tiefeIdx = teile.indexOf('depth')
  const scoreIdx = teile.indexOf('score')
  const pvIdx = teile.indexOf('pv')
  if (tiefeIdx < 0 || scoreIdx < 0 || pvIdx < 0) return null
  const tiefe = Number(teile[tiefeIdx + 1])
  const art = teile[scoreIdx + 1]
  const wert = Number(teile[scoreIdx + 2])
  if (!Number.isFinite(tiefe) || !Number.isFinite(wert)) return null
  // Zwischenwerte einer noch laufenden Suche sind keine echte Bewertung.
  if (teile.includes('lowerbound') || teile.includes('upperbound')) return null
  const pv = teile.slice(pvIdx + 1).filter((z) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(z))
  const mpIdx = teile.indexOf('multipv')
  const nr = mpIdx >= 0 ? Number(teile[mpIdx + 1]) : undefined
  const mehrfach = nr !== undefined && Number.isFinite(nr) ? { mehrfachNr: nr } : {}
  if (art === 'cp') return { tiefe, cp: wert, pv, ...mehrfach }
  if (art === 'mate') return { tiefe, matt: wert, pv, ...mehrfach }
  return null
}

/** Liest "bestmove e2e4 ponder …". Gibt den Zug oder null zurück. */
export function leseBestmove(zeile: string): string | null {
  if (!zeile.startsWith('bestmove ')) return null
  const zug = zeile.split(/\s+/)[1]
  if (!zug || zug === '(none)') return null
  return zug
}

/**
 * Wandelt eine Bewertung in Centipawn um. Matt wird als großer Wert dargestellt,
 * damit Vergleiche funktionieren. Ergebnis aus Sicht der Seite am Zug.
 */
export function bewertungInCp(z: Analysezeile): number {
  if (z.matt !== undefined) {
    const vorzeichen = z.matt > 0 ? 1 : -1
    return vorzeichen * (100000 - Math.abs(z.matt) * 100)
  }
  return z.cp ?? 0
}
