// Nur für Tests: Engine-Daten in Kurzschreibweise.
import type { Ergebnis } from '../engine/EngineClient'

/** [Bewertung in Centipawn oder "#n" für Matt, Zug, Zug, …] je Variante. */
export function analyse(...varianten: [number | `#${number}`, ...string[]][]): Ergebnis {
  const v = varianten.map(([wert, ...pv], i) => ({
    tiefe: 16,
    pv,
    mehrfachNr: i + 1,
    ...(typeof wert === 'number' ? { cp: wert } : { matt: Number(wert.slice(1)) }),
  }))
  return { bestzug: v[0].pv[0], varianten: v, tiefe: 16 }
}

/** Liest eine Stockfish-Analyse aus testpartien.json: Varianten getrennt durch „|“, vorn die Bewertung. */
export function leseAnalyse(text: string | undefined): Ergebnis | null {
  if (!text) return null
  return analyse(...text.split('|').map((v) => {
    const [wert, ...pv] = v.split(' ')
    return [wert.startsWith('#') ? (wert as `#${number}`) : Number(wert), ...pv] as [number | `#${number}`, ...string[]]
  }))
}
