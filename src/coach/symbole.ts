// Zugsymbole im Stil von chess.com: farbiger Kreis mit weißem Zeichen. Jeder Zug bekommt eines.
import type { Bewertung } from './einstufung'

/** Bei Aufgaben gibt es nur richtig und falsch. */
export type SymbolArt = Bewertung | 'richtig' | 'falsch'

export interface ZugSymbol {
  farbe: string
  titel: string
  /** Zeichen als Pfade in einem Feld von 24 × 24. `linie` wird gezeichnet, `flaeche` gefüllt. */
  linie?: string
  flaeche?: string
}

const AUSRUF = (x: number) => `M${x - 1.7} 5.2h3.4l-.55 8.6h-2.3zM${x - 1.6} 15.7h3.2v3.1h-3.2z`
const FRAGE = (x: number) => `M${x - 3.1} 9.1c0-2.1 1.3-3.4 3.2-3.4s3.2 1.2 3.2 2.9c0 2.5-3.2 2.6-3.2 5.4`
const PUNKT = (x: number) => `M${x - 1.55} 16h3.1v3h-3.1z`

export const ZUG_SYMBOLE: Record<SymbolArt, ZugSymbol> = {
  richtig: { farbe: '#5a9e35', titel: 'Richtig', linie: 'M6.4 12.6l3.7 3.7 7.6-8' },
  falsch: { farbe: '#d63b2b', titel: 'Falsch', linie: 'M8 8l8 8M16 8l-8 8' },
  brillant: { farbe: '#26c2a3', titel: 'Brillant', flaeche: AUSRUF(8.6) + AUSRUF(15.4) },
  stark: { farbe: '#749bbf', titel: 'Großartig', flaeche: AUSRUF(12) },
  bester: {
    farbe: '#81b64c', titel: 'Bester Zug',
    flaeche: 'M12 4.6l2.2 4.8 5.2.6-3.9 3.5 1.1 5.2L12 16.1l-4.6 2.6 1.1-5.2L4.6 10l5.2-.6z',
  },
  ausgezeichnet: {
    farbe: '#81b64c', titel: 'Ausgezeichnet',
    flaeche: 'M5.4 10.8h2.7v7.4H5.4zM9.3 10.9l2.9-5.7c1.2 0 2 .9 1.8 2.1l-.5 2.6h4.1c.9 0 1.5.8 1.3 1.7l-1.2 5.3c-.2.8-.8 1.3-1.6 1.3H11c-.7 0-1.7-.5-1.7-1.2z',
  },
  gut: { farbe: '#95b776', titel: 'Gut', linie: 'M6.4 12.6l3.7 3.7 7.6-8' },
  erzwungen: { farbe: '#96af8b', titel: 'Einziger Zug', linie: 'M6 12h11M12.8 7.6l4.4 4.4-4.4 4.4' },
  ungenau: { farbe: '#f7c631', titel: 'Ungenau', linie: FRAGE(8.4), flaeche: PUNKT(8.4) + AUSRUF(16.4) },
  fehler: { farbe: '#ffa459', titel: 'Fehler', linie: FRAGE(12), flaeche: PUNKT(12) },
  patzer: { farbe: '#fa412d', titel: 'Patzer', linie: FRAGE(7.9) + FRAGE(16), flaeche: PUNKT(7.9) + PUNKT(16) },
}
