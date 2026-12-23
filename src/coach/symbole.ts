// Zugsymbole im Stil von chess.com: farbiger Kreis mit weißem Zeichen. Jeder Zug bekommt eines.
import type { Bewertung } from './einstufung'
import { KATEGORIEN } from './kategorien'

/** Bei Aufgaben gibt es nur richtig und falsch. */
export type SymbolArt = Bewertung | 'richtig' | 'falsch'

export interface ZugSymbol {
  farbe: string
  titel: string
  /** Zeichen als Pfade in einem Feld von 24 × 24. `linie` wird gezeichnet, `flaeche` gefüllt. */
  linie?: string
  /** Strichstärke von `linie`. */
  breite?: number
  flaeche?: string
}

const AUSRUF = (x: number) => `M${x - 1.45} 5h2.9l-.45 8.7h-2zM${x - 1.15} 16.2h2.3v2.3h-2.3z`
/** Fragezeichen mit der halben Breite r und seinem Punkt. */
const FRAGE = (x: number, r: number) => `M${x - r} 9.4C${x - r} 7 ${x - r * 0.5} 6.05 ${x} 6.05S${x + r} 7 ${x + r} 8.7C${x + r} 11.3 ${x} 11 ${x} 14.5`
const PUNKT = (x: number) => `M${x - 1.15} 16.2h2.3v2.3h-2.3z`
const HAKEN = 'M4.9 12.5l2.1-2.1 3.1 3.1 6.9-6.9 2.1 2.1-9 9z'
const KREUZ = 'M8.6 6.4L12 9.8l3.4-3.4 2.2 2.2L14.2 12l3.4 3.4-2.2 2.2L12 14.2l-3.4 3.4-2.2-2.2L9.8 12 6.4 8.6z'

const ZEICHEN: Record<SymbolArt, Omit<ZugSymbol, 'titel'>> = {
  richtig: { farbe: '#81b64c', flaeche: HAKEN },
  falsch: { farbe: '#fa412d', flaeche: KREUZ },
  brillant: { farbe: '#26c2a3', flaeche: AUSRUF(8.7) + AUSRUF(15.3) },
  stark: { farbe: '#749bbf', flaeche: AUSRUF(12) },
  bester: { farbe: '#81b64c', flaeche: 'M12 4.4l2.35 4.75 5.25.77-3.8 3.7.9 5.23L12 16.4l-4.7 2.45.9-5.23-3.8-3.7 5.25-.77z' },
  ausgezeichnet: {
    farbe: '#81b64c',
    flaeche: 'M5.2 11.2h2.4v6.6H5.2zM9.4 11.1l2.5-5.9c1.4-.2 2.3.8 2.1 2.2l-.4 2.6h3.9c1 0 1.6.9 1.4 1.8l-1.2 4.8c-.2.8-.8 1.3-1.6 1.3h-4.9c-.8 0-1.8-.5-1.8-1.3z',
  },
  gut: { farbe: '#95b776', flaeche: HAKEN },
  theorie: { farbe: '#d5a47d', flaeche: 'M11.2 7.7C9.5 6.6 7.3 6.2 4.9 6.3v10.2c2.4-.1 4.6.3 6.3 1.4zM12.8 7.7c1.7-1.1 3.9-1.5 6.3-1.4v10.2c-2.4-.1-4.6.3-6.3 1.4z' },
  ungenau: { farbe: '#f7c631', linie: FRAGE(8.7, 2.45), breite: 2.5, flaeche: PUNKT(8.7) + AUSRUF(16.2) },
  fehler: { farbe: '#ffa459', linie: FRAGE(12, 2.8), breite: 2.9, flaeche: PUNKT(12) },
  verpasst: { farbe: '#ff7769', flaeche: KREUZ },
  patzer: { farbe: '#fa412d', linie: FRAGE(7.9, 2.3) + FRAGE(16.1, 2.3), breite: 2.5, flaeche: PUNKT(7.9) + PUNKT(16.1) },
  erzwungen: { farbe: '#96af8b', flaeche: 'M4.9 10.2h6.6V6.6l7.4 5.4-7.4 5.4v-3.6H4.9z' },
}

const TITEL: Partial<Record<SymbolArt, string>> = { richtig: 'Richtig', falsch: 'Falsch' }

export const ZUG_SYMBOLE = Object.fromEntries(
  Object.entries(ZEICHEN).map(([art, z]) => [art, { ...z, titel: TITEL[art as SymbolArt] ?? KATEGORIEN[art as Bewertung].name }]),
) as Record<SymbolArt, ZugSymbol>
