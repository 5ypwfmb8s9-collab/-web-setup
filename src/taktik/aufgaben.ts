// Taktik-Aufgaben aus der Lichess-Puzzle-Datenbank (CC0). Die Daten werden nachgeladen,
// damit die App schnell startet. Der erste Zug jeder Aufgabe gehört dem Gegner.
import { Chess } from 'chess.js'
import { spieleUci } from '../game/notation'
import type { Thema } from './themen'

export interface Raetsel {
  id: string
  /** Stellung vor dem ersten Zug des Gegners. */
  fen: string
  /** Züge in UCI: Gegner, du, Gegner, du … */
  zuege: string[]
  wertung: number
  gespielt: number
  themen: Thema[]
  /** Gehört zum Vorrat für die Aufgabe des Tages. */
  tag: boolean
}

type Roh = [string, string, string, number, number, string, number]

let geladen: Promise<Raetsel[]> | null = null

export function ladeAufgaben(): Promise<Raetsel[]> {
  geladen ??= import('./aufgaben.json').then((m) =>
    (m.default as unknown as Roh[]).map(([id, fen, zuege, wertung, gespielt, themen, tag]) => ({
      id, fen, zuege: zuege.split(' '), wertung, gespielt, themen: themen.split(' ') as Thema[], tag: tag === 1,
    })),
  )
  // Nach einem Netzfehler darf der nächste Versuch neu laden.
  geladen.catch(() => (geladen = null))
  return geladen
}

/** Farbe, mit der man die Aufgabe löst (der Gegner zieht zuerst). */
export function loeserFarbe(r: Raetsel): 'w' | 'b' {
  return r.fen.split(' ')[1] === 'w' ? 'b' : 'w'
}

export const amZugText = (farbe: 'w' | 'b') => (farbe === 'w' ? 'Weiß am Zug' : 'Schwarz am Zug')

/** Stellung nach dem ersten Zug des Gegners, also die eigentliche Aufgabe. */
export function aufgabenStellung(r: Raetsel): { fen: string; letzter: { from: string; to: string } } {
  const spiel = new Chess(r.fen)
  const zug = spieleUci(spiel, r.zuege[0])
  return { fen: spiel.fen(), letzter: { from: zug?.from ?? '', to: zug?.to ?? '' } }
}

/**
 * Prüft einen Zug an der Stelle `index` der Lösung. Jedes Matt zählt, auch wenn es ein
 * anderes ist als in der Datenbank.
 */
export function pruefeZug(r: Raetsel, fen: string, index: number, uci: string): 'richtig' | 'matt' | 'falsch' {
  const spiel = new Chess(fen)
  if (!spieleUci(spiel, uci)) return 'falsch'
  if (spiel.isCheckmate()) return 'matt'
  return r.zuege[index] === uci ? 'richtig' : 'falsch'
}

function streuwert(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/**
 * Die nächste Aufgabe zu einem Thema: nah an der eigenen Wertung und noch nicht gesehen.
 * Das Ergebnis ist fest, solange sich `gesehen` nicht ändert. So öffnet die Liste genau
 * die Aufgabe, die ihr Vorschaubild zeigt.
 */
export function naechsteAufgabe(alle: Raetsel[], thema: Thema, wertung: number, gesehen: ReadonlySet<string>, ausser?: string): Raetsel | null {
  const passend = alle.filter((r) => (thema === 'mix' || r.themen.includes(thema)) && r.id !== ausser)
  const neu = passend.filter((r) => !gesehen.has(r.id))
  const liste = neu.length > 0 ? neu : passend
  let beste: Raetsel | null = null
  let besterWert = Infinity
  for (const r of liste) {
    const wert = Math.abs(r.wertung - wertung) + (streuwert(r.id + thema) % 120)
    if (wert < besterWert) {
      besterWert = wert
      beste = r
    }
  }
  return beste
}

/** Tageszahl nach Ortszeit, damit die Aufgabe um Mitternacht wechselt. */
export function tagesZahl(datum: Date): number {
  return Math.floor(Date.UTC(datum.getFullYear(), datum.getMonth(), datum.getDate()) / 86_400_000)
}

export function aufgabeDesTages(alle: Raetsel[], datum: Date): Raetsel | null {
  const vorrat = alle.filter((r) => r.tag).sort((a, b) => streuwert(a.id) - streuwert(b.id))
  return vorrat[tagesZahl(datum) % vorrat.length] ?? null
}

export interface Wertung {
  wertung: number
  anzahl: number
}

/** Neue Wertung nach dem Elo-Prinzip. Am Anfang bewegt sie sich schneller. */
export function neueWertung(alt: Wertung, aufgabe: number, geloest: boolean): Wertung {
  const erwartung = 1 / (1 + 10 ** ((aufgabe - alt.wertung) / 400))
  const k = alt.anzahl < 10 ? 60 : alt.anzahl < 30 ? 40 : 24
  const neu = alt.wertung + k * ((geloest ? 1 : 0) - erwartung)
  return { wertung: Math.round(Math.max(400, Math.min(2800, neu))), anzahl: alt.anzahl + 1 }
}
