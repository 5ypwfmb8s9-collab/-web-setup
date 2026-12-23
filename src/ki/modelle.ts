// Welche Claude-Modelle zur Wahl stehen und was sie kosten.
// Preise in US-Dollar je eine Million Tokens, Stand Dezember 2026.
import type { KiModellId } from '../speicher/einstellungen'

export interface KiModell {
  id: KiModellId
  name: string
  text: string
  eingabe: number
  ausgabe: number
  /** Preis für Text, den Claude aus dem letzten Aufruf noch kennt. */
  gelesen: number
  /** Lehnt das Modell eine Anfrage ab, darf ein anderes einspringen. Haiku kann das nicht. */
  ersatz: boolean
  /** Geschätzte Kosten einer Partie mit 40 eigenen Zügen, jeder einmal erklärt. */
  partie: string
}

export const MODELLE: KiModell[] = [
  { id: 'claude-opus-5-6', name: 'Opus 5.6', text: 'Erklärt am gründlichsten', eingabe: 4, ausgabe: 20, gelesen: 0.2, ersatz: true, partie: 'etwa 1 $' },
  { id: 'claude-sonnet-5-6', name: 'Sonnet 5.6', text: 'Fast so gut, halber Preis', eingabe: 2, ausgabe: 10, gelesen: 0.1, ersatz: true, partie: 'etwa 0,50 $' },
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', text: 'Am schnellsten und günstigsten', eingabe: 0.1, ausgabe: 0.5, gelesen: 0.01, ersatz: false, partie: 'etwa 0,03 $' },
]

export function modellZu(id: string): KiModell {
  return MODELLE.find((m) => m.id === id) ?? MODELLE[0]
}

export interface Tokens {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
}

/** Kosten eines Aufrufs in US-Dollar. Text in den Zwischenspeicher zu schreiben kostet ein Viertel Aufschlag. */
export function kosten(m: KiModell, t: Tokens): number {
  return (
    t.input_tokens * m.eingabe
    + (t.cache_creation_input_tokens ?? 0) * m.eingabe * 1.25
    + (t.cache_read_input_tokens ?? 0) * m.gelesen
    + t.output_tokens * m.ausgabe
  ) / 1_000_000
}
