// Ablauf einer Aufgabe als reine Funktion: Der Gegner zieht, du antwortest, falsche Züge werden
// zurückgenommen und dürfen wiederholt werden. Die Oberfläche spielt nur die Zeiten und Töne dazu.
import { Chess, type Move } from 'chess.js'
import { spieleUci } from '../game/notation'
import { loeserFarbe, pruefeZug, type Raetsel } from './aufgaben'

export type Phase =
  | 'anfang' // Der Gegner macht gleich seinen ersten Zug.
  | 'du'
  | 'gegner' // Dein Zug war richtig, die Antwort folgt.
  | 'falsch' // Der falsche Zug steht noch kurz auf dem Brett.
  | 'zeigen' // Die Lösung läuft ab.
  | 'fertig'

export interface Loesungsstand {
  phase: Phase
  /** Gespielte Züge der Lösung. Der erste gehört dem Gegner. */
  zuege: Move[]
  /** Der falsche Zug, solange er auf dem Brett steht, und der letzte Fehlversuch für die Erklärung. */
  falsch: Move | null
  letzterFehler: Move | null
  fehler: number
  /** Höchste gezeigte Tippstufe, 0 = keine. */
  tipp: number
  /** Tippstufe für die aktuelle Stellung. */
  tippJetzt: number
  aufgedeckt: boolean
}

export type Ereignis = { art: 'naechster' } | { art: 'zug'; uci: string } | { art: 'zuruecknehmen' } | { art: 'tipp' } | { art: 'loesung' }

export const ANFANG: Loesungsstand = {
  phase: 'anfang', zuege: [], falsch: null, letzterFehler: null, fehler: 0, tipp: 0, tippJetzt: 0, aufgedeckt: false,
}

/** Stellung der Lösung, ohne einen falschen Zug, der noch auf dem Brett steht. */
export function stellung(r: Raetsel, s: Loesungsstand): string {
  return s.zuege.at(-1)?.after ?? r.fen
}

export function weiter(r: Raetsel, s: Loesungsstand, e: Ereignis): Loesungsstand {
  const spiel = new Chess(stellung(r, s))
  switch (e.art) {
    case 'naechster': {
      if (s.phase !== 'anfang' && s.phase !== 'gegner' && s.phase !== 'zeigen') return s
      const zug = spieleUci(spiel, r.zuege[s.zuege.length])
      if (!zug) return { ...s, phase: 'fertig' }
      const zuege = [...s.zuege, zug]
      const phase: Phase = zuege.length >= r.zuege.length ? 'fertig' : s.phase === 'zeigen' ? 'zeigen' : 'du'
      return { ...s, zuege, phase }
    }
    case 'zug': {
      if (s.phase !== 'du') return s
      const urteil = pruefeZug(r, spiel.fen(), s.zuege.length, e.uci)
      const zug = spieleUci(spiel, e.uci)
      if (!zug) return s
      if (urteil === 'falsch') return { ...s, phase: 'falsch', falsch: zug, letzterFehler: zug, fehler: s.fehler + 1 }
      const zuege = [...s.zuege, zug]
      const fertig = urteil === 'matt' || zuege.length >= r.zuege.length
      return { ...s, zuege, phase: fertig ? 'fertig' : 'gegner', letzterFehler: null, tippJetzt: 0 }
    }
    case 'zuruecknehmen':
      return s.phase === 'falsch' ? { ...s, phase: 'du', falsch: null } : s
    case 'tipp': {
      if (s.phase !== 'du' || s.tippJetzt >= 3) return s
      const tippJetzt = s.tippJetzt + 1
      return { ...s, tippJetzt, tipp: Math.max(s.tipp, tippJetzt) }
    }
    case 'loesung':
      return s.phase === 'du' || s.phase === 'falsch' ? { ...s, phase: 'zeigen', falsch: null, letzterFehler: null, aufgedeckt: true } : s
  }
}

export type Ergebnis = 'geloest' | 'hilfe' | 'falsch'

/**
 * Was zählt? Der erste Fehler (oder das Aufdecken) entscheidet sofort, danach ändert sich nichts mehr.
 * Gibt nur beim Übergang ein Ergebnis zurück, damit jede Aufgabe genau einmal gewertet wird.
 */
export function neuesErgebnis(alt: Loesungsstand, neu: Loesungsstand): Ergebnis | null {
  const verfehlt = (s: Loesungsstand) => s.fehler > 0 || s.aufgedeckt
  if (verfehlt(alt)) return null
  if (verfehlt(neu)) return 'falsch'
  if (alt.phase !== 'fertig' && neu.phase === 'fertig') return neu.tipp > 0 ? 'hilfe' : 'geloest'
  return null
}

/** Eigene Züge, die bis zur Lösung noch fehlen. */
export function restZuege(r: Raetsel, s: Loesungsstand): number {
  return Math.ceil((r.zuege.length - s.zuege.length) / 2)
}

export function werIstDran(r: Raetsel, s: Loesungsstand): 'w' | 'b' | null {
  return s.phase === 'du' ? loeserFarbe(r) : null
}
