// Taktik-Aufgaben aus der Lichess-Puzzle-Datenbank (CC0). Die Daten werden nachgeladen,
// damit die App schnell startet. Der erste Zug jeder Aufgabe gehört dem Gegner.
import { Chess, type Move } from 'chess.js'
import { spieleUci } from '../game/notation'
import { istMattThema, type Thema } from './themen'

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
  /** So begann die Partie, aus der die Stellung stammt: Name der Eröffnung im Verzeichnis. */
  eroeffnung?: string
  /** Von scripts/eigene_aufgaben.mjs gefunden. Die Wertung ist nur geschätzt. */
  eigen?: true
  /** Von scripts/matts.mjs ausgewählt. Kommt nur in den Matt-Themen vor. */
  zusatz?: true
  /** Von scripts/angriffe.mjs gefunden, zählt auch als eigen: ein Matt, das man mit einem ruhigen Zug vorbereitet. */
  angriff?: true
}

export interface Aufgabendaten {
  eroeffnungen: string[]
  aufgaben: (string | number)[][]
}

export function ausDaten({ eroeffnungen, aufgaben }: Aufgabendaten, art?: 'eigen' | 'zusatz' | 'angriff'): Raetsel[] {
  return (aufgaben as [string, string, string, number, number, string, number, number?][]).map(([id, fen, zuege, wertung, gespielt, themen, tag, nr]) => {
    const r: Raetsel = { id, fen, zuege: zuege.split(' '), wertung, gespielt, themen: themen.split(' ') as Thema[], tag: tag === 1 }
    if (nr !== undefined) r.eroeffnung = eroeffnungen[nr]
    if (art) r[art] = true
    if (art === 'angriff') r.eigen = true
    return r
  })
}

let geladen: Promise<Raetsel[]> | null = null

export function ladeAufgaben(): Promise<Raetsel[]> {
  geladen ??= Promise.all([import('./aufgaben.json'), import('./eigene.json')]).then(([lichess, eigene]) => [...ausDaten(lichess.default), ...ausDaten(eigene.default, 'eigen')])
  // Nach einem Netzfehler darf der nächste Versuch neu laden.
  geladen.catch(() => (geladen = null))
  return geladen
}

let angriffe: Promise<Raetsel[]> | null = null

/** Die Aufgaben zu „Matt vorbereiten“. */
export function ladeAngriffe(): Promise<Raetsel[]> {
  angriffe ??= import('./angriffe.json').then((d) => ausDaten(d.default, 'angriff'))
  angriffe.catch(() => (angriffe = null))
  return angriffe
}

let alles: Promise<Raetsel[]> | null = null

/** Alle Aufgaben, dazu die vielen Matts aus den Matt-Themen und die vorbereiteten. */
export function ladeAlles(): Promise<Raetsel[]> {
  alles ??= Promise.all([ladeAufgaben(), import('./matts.json'), ladeAngriffe()]).then(([grund, matts, vorbereitet]) => [...grund, ...ausDaten(matts.default, 'zusatz'), ...vorbereitet])
  alles.catch(() => (alles = null))
  return alles
}

/** Eigene Aufgaben heißen „z“ und dann die Partie auf Lichess mit der Nummer des Halbzugs davor. */
export function lichessAdresse(r: Raetsel): string {
  return r.eigen ? `https://lichess.org/${r.id.slice(1, 9)}#${Number(r.id.slice(9)) + 1}` : `https://lichess.org/training/${r.id}`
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

/** Die ganze Lösung mit dem ersten Zug des Gegners. */
export function loesungszuege(r: Raetsel): Move[] {
  const spiel = new Chess(r.fen)
  return r.zuege.flatMap((u) => spieleUci(spiel, u) ?? [])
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

/** Die Aufgaben je Eröffnung, mit der ihre Partie begonnen hat. */
export function jeEroeffnung(alle: Raetsel[]): Map<string, Raetsel[]> {
  const je = new Map<string, Raetsel[]>()
  for (const r of alle) {
    if (!r.eroeffnung) continue
    const liste = je.get(r.eroeffnung)
    if (liste) liste.push(r)
    else je.set(r.eroeffnung, [r])
  }
  return je
}

/** Woraus geübt wird: ein Thema oder die Aufgaben zu einer Eröffnung. */
export type Fach = Thema | { eroeffnung: string }

export function imFach(r: Raetsel, fach: Fach): boolean {
  if (typeof fach !== 'string') return r.eroeffnung === fach.eroeffnung
  // Die eigenen Aufgaben haben nur eine geschätzte Wertung und bleiben deshalb unter sich.
  if (fach === 'angriff' || r.angriff) return fach === 'angriff' && r.angriff === true
  if (fach === 'eigen' || r.eigen) return fach === 'eigen' && r.eigen === true
  // Im Mix und bei den Motiven käme sonst fast nur noch Matt.
  if (r.zusatz && !istMattThema(fach)) return false
  if (fach === 'matt') return endetMatt(r)
  return fach === 'mix' || r.themen.includes(fach)
}

/** Jedes Matt aus der Datenbank ist mit seiner Länge gekennzeichnet. */
export function endetMatt(r: Raetsel): boolean {
  return r.themen.some((t) => t.startsWith('mateIn'))
}

/**
 * Die nächste Aufgabe zu einem Thema: nah an der eigenen Wertung und noch nicht gesehen.
 * Das Ergebnis ist fest, solange sich `gesehen` nicht ändert. So öffnet die Liste genau
 * die Aufgabe, die ihr Vorschaubild zeigt.
 */
export function naechsteAufgabe(alle: Raetsel[], fach: Fach, wertung: number, gesehen: ReadonlySet<string>, ausser?: string): Raetsel | null {
  const passend = alle.filter((r) => imFach(r, fach) && r.id !== ausser)
  const neu = passend.filter((r) => !gesehen.has(r.id))
  const liste = neu.length > 0 ? neu : passend
  const name = typeof fach === 'string' ? fach : fach.eroeffnung
  let beste: Raetsel | null = null
  let besterWert = Infinity
  for (const r of liste) {
    const wert = Math.abs(r.wertung - wertung) + (streuwert(r.id + name) % 120)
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
