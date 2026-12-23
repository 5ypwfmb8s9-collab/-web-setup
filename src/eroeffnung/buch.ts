// Das Eröffnungsbuch: Welche Stellungen gehören zur Theorie, und wie heißen sie?
// Daten: Eröffnungsnamen von Lichess (gemeinfrei, CC0), aufbereitet mit scripts/eroeffnungen.mjs.
import type { Move } from 'chess.js'
import { KENNUNG_LAENGE, ausBasis64, kennung } from './kennung'

interface Buch {
  namen: string[]
  /** Aneinandergereihte Einträge aus Kennung und Namensnummer, nach Kennung sortiert. */
  buch: string
}

const EINTRAG = KENNUNG_LAENGE + 2
let daten: Buch | null = null
let laedt: Promise<void> | null = null

/** Lädt das Buch nach. Bis dahin bekommt kein Zug die Bewertung „Theorie“. */
export function ladeBuch(): Promise<void> {
  laedt ??= import('./buch.json').then((m) => {
    daten = m.default as Buch
  }).catch(() => {
    laedt = null
  })
  return laedt
}

/**
 * Name der Eröffnung zu einer Stellung, z. B. „Italienische Partie, Giuoco Piano“. Leer, wenn die
 * Stellung zur Theorie gehört, aber noch keinen Namen hat. null, wenn sie nicht im Buch steht.
 */
export function eroeffnungZu(fen: string): string | null {
  if (!daten) return null
  const gesucht = kennung(fen)
  let unten = 0
  let oben = daten.buch.length / EINTRAG - 1
  while (unten <= oben) {
    const mitte = (unten + oben) >> 1
    const start = mitte * EINTRAG
    const hier = daten.buch.slice(start, start + KENNUNG_LAENGE)
    if (hier === gesucht) return daten.namen[ausBasis64(daten.buch.slice(start + KENNUNG_LAENGE, start + EINTRAG))].replace('|', ', ')
    if (hier < gesucht) unten = mitte + 1
    else oben = mitte - 1
  }
  return null
}

/** Name der Eröffnung, wenn der Zug von einer Buchstellung in eine andere führt, sonst null. */
export function theorieZug(fenVorher: string, fenNachher: string): string | null {
  const nachher = eroeffnungZu(fenNachher)
  if (nachher === null || (eroeffnungZu(fenVorher) === null && !fenVorher.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w'))) return null
  return nachher || 'Eröffnungstheorie'
}

/** So viele Halbzüge weit lohnt es sich, im Buch nachzusehen. */
const BUCH_TIEFE = 36

/** Die Eröffnung einer Partie: der letzte Name, den eine ihrer Stellungen im Buch hat. */
export function eroeffnungDer(zuege: Move[]): string | null {
  for (let i = Math.min(zuege.length, BUCH_TIEFE) - 1; i >= 0; i--) {
    const name = eroeffnungZu(zuege[i].after)
    if (name) return name
  }
  return null
}
