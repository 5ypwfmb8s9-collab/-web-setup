// Zugsymbole wie in der Schachpraxis üblich. Jeder Zug bekommt eines.
import type { Bewertung } from './coach'

export interface ZugSymbol {
  text: string
  /** Hintergrundfarbe des Abzeichens (Tailwind-Klasse). */
  hintergrund: string
  titel: string
}

export const ZUG_SYMBOLE: Record<Bewertung, ZugSymbol> = {
  bester: { text: '!', hintergrund: 'bg-emerald-500', titel: 'Bester Zug' },
  gut: { text: '✓', hintergrund: 'bg-lime-600', titel: 'Guter Zug' },
  ungenau: { text: '?!', hintergrund: 'bg-amber-500', titel: 'Ungenauer Zug' },
  fehler: { text: '?', hintergrund: 'bg-orange-600', titel: 'Fehler' },
  patzer: { text: '??', hintergrund: 'bg-red-600', titel: 'Patzer' },
}
