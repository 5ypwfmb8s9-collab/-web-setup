// Zugsymbole im Stil von chess.com. Jeder Zug bekommt eines.
import type { Bewertung } from './coach'

export interface ZugSymbol {
  text: string
  /** Hintergrundfarbe des Abzeichens (Tailwind-Klasse mit Farbwert). */
  hintergrund: string
  /** Schriftfarbe auf dem Abzeichen. */
  textfarbe: string
  titel: string
}

const WEISS = 'text-white'
const DUNKEL = 'text-stone-900'

export const ZUG_SYMBOLE: Record<Bewertung, ZugSymbol> = {
  brillant: { text: '!!', hintergrund: 'bg-[#1baca6]', textfarbe: WEISS, titel: 'Brillant' },
  stark: { text: '!', hintergrund: 'bg-[#5c8bb0]', textfarbe: WEISS, titel: 'Stark' },
  bester: { text: '★', hintergrund: 'bg-[#96bc4b]', textfarbe: WEISS, titel: 'Bester Zug' },
  gut: { text: '✓', hintergrund: 'bg-[#a3b855]', textfarbe: WEISS, titel: 'Guter Zug' },
  ungenau: { text: '?!', hintergrund: 'bg-[#f7c631]', textfarbe: DUNKEL, titel: 'Ungenau' },
  fehler: { text: '?', hintergrund: 'bg-[#e58f2a]', textfarbe: WEISS, titel: 'Fehler' },
  patzer: { text: '??', hintergrund: 'bg-[#ca3431]', textfarbe: WEISS, titel: 'Patzer' },
}
