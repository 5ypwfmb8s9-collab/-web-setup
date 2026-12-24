// Die elf Bewertungen mit Namen, Zeichen und Bedeutung. Diese Texte stehen in der Zeichenerklärung.
import type { Bewertung } from './einstufung'

export interface Kategorie {
  name: string
  /** Schachzeichen hinter dem Zug, z. B. „!!“. */
  zeichen: string
  bedeutung: string
  /** Wann die App diese Bewertung vergibt. */
  wann: string
}

export const KATEGORIEN: Record<Bewertung, Kategorie> = {
  brillant: {
    name: 'Brillant', zeichen: '!!',
    bedeutung: 'Ein außergewöhnlicher, überraschender und besonders starker Zug.',
    wann: 'Du bietest eine Figur an, das Opfer ist korrekt, und du stehst danach nicht schlechter.',
  },
  stark: {
    name: 'Großartig', zeichen: '!',
    bedeutung: 'Ein besonders starker Zug, der eine wichtige Chance nutzt.',
    wann: 'Der einzige gute Zug: Jeder andere kostet mindestens 15 Prozentpunkte Gewinnchance.',
  },
  bester: {
    name: 'Bester Zug', zeichen: '',
    bedeutung: 'Der beste Zug laut Stockfish.',
    wann: 'Kein anderer Zug hält mehr Vorteil oder weniger Nachteil.',
  },
  ausgezeichnet: {
    name: 'Ausgezeichnet', zeichen: '',
    bedeutung: 'Ein nahezu perfekter Zug.',
    wann: 'Er kostet höchstens 2 Prozentpunkte Gewinnchance.',
  },
  gut: {
    name: 'Gut', zeichen: '',
    bedeutung: 'Ein solider und sinnvoller Zug.',
    wann: 'Er kostet 2 bis 5 Prozentpunkte Gewinnchance.',
  },
  theorie: {
    name: 'Theorie', zeichen: '',
    bedeutung: 'Ein bekannter Zug aus der Eröffnungstheorie.',
    wann: 'Die Stellung steht im Eröffnungsbuch. Schwache Buchzüge bekommen trotzdem ihre echte Bewertung.',
  },
  ungenau: {
    name: 'Ungenauigkeit', zeichen: '?!',
    bedeutung: 'Der Zug ist spielbar, aber nicht optimal.',
    wann: 'Er kostet 5 bis 10 Prozentpunkte Gewinnchance.',
  },
  fehler: {
    name: 'Fehler', zeichen: '?',
    bedeutung: 'Der Zug verschlechtert die Stellung deutlich.',
    wann: 'Er kostet 10 bis 20 Prozentpunkte Gewinnchance.',
  },
  verpasst: {
    name: 'Chance verpasst', zeichen: '',
    bedeutung: 'Eine starke Gelegenheit wurde nicht genutzt.',
    wann: 'Der Gegner hatte dir eine große Chance gegeben oder ein kurzes Matt war möglich. Schlechter als davor stehst du nicht.',
  },
  patzer: {
    name: 'Patzer', zeichen: '??',
    bedeutung: 'Ein schwerer Fehler, der die Stellung massiv verschlechtert.',
    wann: 'Er kostet mehr als 20 Prozentpunkte Gewinnchance.',
  },
  erzwungen: {
    name: 'Erzwungen', zeichen: '',
    bedeutung: 'Es gab kaum eine echte Wahl.',
    wann: 'Nur ein Zug war erlaubt, oder im Schach war nur einer brauchbar.',
  },
}
