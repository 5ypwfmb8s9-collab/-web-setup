// Reine Funktionen zum Lesen der UCI-Ausgabe von Stockfish. Ohne Worker testbar.

export interface Analysezeile {
  tiefe: number
  /** Bewertung in Centipawn aus Sicht der Seite am Zug. */
  cp?: number
  /** Matt in n Zügen aus Sicht der Seite am Zug (negativ = Seite am Zug wird matt gesetzt). */
  matt?: number
  /** Hauptvariante als UCI-Züge, z. B. ['e2e4', 'e7e5']. */
  pv: string[]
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
  if (art === 'cp') return { tiefe, cp: wert, pv }
  if (art === 'mate') return { tiefe, matt: wert, pv }
  return null
}

/**
 * Sammelt die Varianten einer Suche. Stockfish schickt sie blockweise: multipv 1, 2, 3 … Endet die Zeit
 * mitten in einer Tiefe, mischt der letzte Block neue und alte Werte, und manche Zeile nennt nur eine
 * Schranke. Vergleichen lassen sich nur Varianten gleicher Tiefe, deshalb zählt der letzte vollständige Block.
 */
export class Variantensammler {
  private block: (Analysezeile | null)[] = []
  private fertig: Analysezeile[] = []
  /** So viele Zeilen hat ein Block. Gibt es weniger Züge als gewünschte Varianten, ist er kürzer. */
  private laenge: number

  constructor(anzahl: number) {
    this.laenge = anzahl
  }

  /** Nimmt eine Zeile auf. true, wenn damit eine neue Tiefe vollständig vorliegt. */
  lies(zeile: string): boolean {
    if (!zeile.startsWith('info ') || !zeile.includes(' pv ')) return false
    const nr = Number(/ multipv (\d+) /.exec(zeile)?.[1] ?? 1)
    let neu = false
    if (nr === 1) {
      if (this.block.length > 0 && this.block.length < this.laenge) neu = this.schliesse()
      this.block = []
    }
    this.block[nr - 1] = leseInfo(zeile)
    return nr === this.laenge ? this.schliesse() : neu
  }

  private schliesse(): boolean {
    this.laenge = this.block.length
    const zeilen = this.block.flatMap((z) => z ?? [])
    if (zeilen.length < this.laenge || zeilen.some((z) => z.tiefe !== zeilen[0].tiefe)) return false
    this.fertig = zeilen
    return true
  }

  /** Die Varianten, beste zuerst. */
  varianten(): Analysezeile[] {
    if (this.block.length < this.laenge && this.block.length > 0) this.schliesse()
    const [erste] = this.block
    const neu = this.fertig.length === 0 ? this.block.flatMap((z) => z ?? [])
      // Ein Matt gilt sofort, auch wenn die anderen Varianten dieser Tiefe noch fehlen.
      : erste?.matt !== undefined && this.fertig[0].matt === undefined ? [erste, ...this.fertig] : this.fertig
    return neu.filter((z, i) => neu.findIndex((x) => x.pv[0] === z.pv[0]) === i).slice(0, this.laenge)
  }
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
