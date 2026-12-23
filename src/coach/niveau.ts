// Passt die Sprache des Coachs an die Spielstärke an: Anfänger bekommen Fachwörter erklärt,
// starke Spieler zusätzlich die Bewertung in Bauerneinheiten.
import { cpAusGewinn } from '../engine/gewinn'
import { STUFEN } from '../engine/stufen'
import { formatBauern } from './sprache'

export type Niveau = 'einfach' | 'mittel' | 'stark'

/** Die Auswahl in den Einstellungen. */
export const SPRACHEN: Record<'auto' | Niveau, { titel: string; text: string }> = {
  auto: { titel: 'Automatisch', text: 'Richtet sich nach der Stufe deines Gegners' },
  einfach: { titel: 'Einfach', text: 'Erklärt jedes Fachwort, wenn es vorkommt' },
  mittel: { titel: 'Mittel', text: 'Setzt Fachwörter wie Gabel und Fesselung voraus' },
  stark: { titel: 'Fortgeschritten', text: 'Nennt bei Fehlern auch die Bewertung in Bauern' },
}

/** Aus der gewählten Gegnerstufe (1 bis 8). */
export function niveauAusStufe(stufe: number | undefined): Niveau {
  if (stufe === undefined) return 'einfach'
  return stufe <= 3 ? 'einfach' : stufe <= 6 ? 'mittel' : 'stark'
}

/** Namen, die in älteren gespeicherten Partien stehen. */
const FRUEHER: Record<string, number> = { 'Mittel leicht': 3, 'Mittel schwer': 5 }

/** Aus dem Namen der Stufe, wie er bei gespeicherten Partien steht. */
export function niveauAusStufenname(name: string): Niveau {
  return niveauAusStufe(STUFEN.find((s) => s.name === name)?.nummer ?? FRUEHER[name])
}

/** Aus der Wertung bei Taktikaufgaben. */
export function niveauAusWertung(wertung: number): Niveau {
  return wertung < 1200 ? 'einfach' : wertung < 1700 ? 'mittel' : 'stark'
}

const BEGRIFFE: [RegExp, string][] = [
  [/gabelt|Gabel|greift gleichzeitig/, 'Eine Gabel greift zwei Figuren zugleich an. Der Gegner kann nur eine retten.'],
  [/fesselt|Fesselung|gefesselt/, 'Gefesselt heißt: Zieht die Figur weg, ist dahinter etwas Wertvolleres zu holen.'],
  [/Abzugsschach/, 'Beim Abzugsschach zieht eine Figur weg, und die dahinter gibt Schach.'],
  [/Freibauer/, 'Ein Freibauer hat keinen gegnerischen Bauern mehr vor sich oder daneben.'],
  [/Außenposten/, 'Ein Außenposten ist ein Feld, von dem kein Bauer die Figur vertreiben kann.'],
  [/halboffene/, 'Halboffen heißt: Auf der Linie steht nur noch ein Bauer des Gegners.'],
  [/Luftloch/, 'Ein Luftloch ist ein Fluchtfeld für den König, falls auf der Grundreihe Schach droht.'],
  [/Doppelbauer/, 'Doppelbauern stehen hintereinander und können sich nicht decken.'],
  [/Qualität/, 'Die Qualität ist der Unterschied zwischen Turm und Leichtfigur, etwa zwei Bauern.'],
]

/** Erklärung zum ersten Fachwort in den Sätzen, nur für Anfänger. */
export function begriff(saetze: string[], niveau: Niveau): string | null {
  if (niveau !== 'einfach') return null
  const text = saetze.join(' ')
  return BEGRIFFE.find(([muster]) => muster.test(text))?.[1] ?? null
}

/** Bauernwert zu einer Gewinnchance, z. B. „+1,2“. */
export function bauernAus(gewinn: number): string {
  return formatBauern(cpAusGewinn(gewinn))
}
