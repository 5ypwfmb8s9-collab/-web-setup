// Strategie-Training: ruhige Stellungen aus echten Partien, in denen ein Plan klar vorn liegt. Erst den
// Plan erkennen, dann einen Zug dazu finden. Die Varianten hat Stockfish mit dem großen Netz vorab
// berechnet. Ziel, Antworten und Erklärungen entstehen in der App aus diesen Varianten.
import { Chess, type Move } from 'chess.js'
import { DER } from '../coach/sprache'
import { kurs, ziele, type Kurs } from '../coach/strategie'
import { gewinnVon } from '../engine/gewinn'
import type { Analysezeile } from '../engine/uci'
import type { Aktivitaet } from '../fortschritt/statistik'
import { spieleUci, zugInWorten } from '../game/notation'
import type { Lernfrage } from '../lernen/frage'
import { BLICK, antworten } from '../lernen/planfrage'
import { PLAN_ARTEN, type PlanArt } from './plaene'

export interface Planaufgabe {
  id: string
  art: PlanArt
  /** Stellung vor dem letzten Zug des Gegners, damit man sieht, was er gerade gespielt hat. */
  fenVorher: string
  letzter: string
  tiefe: number
  /** Die besten Varianten aus Sicht der Seite am Zug, die stärkste zuerst. */
  varianten: Analysezeile[]
  /** Was der Gegner spielen würde, wenn er noch einmal am Zug wäre. */
  drohung: Analysezeile | null
  /** Wertung der beiden Spieler, aus deren Partie die Stellung stammt. */
  elo: number
}

type RohZeile = [cp: number | null, pv: string, matt?: number]
export type RohAufgabe = [id: string, art: string, fenVorher: string, letzter: string, elo: number, tiefe: number, varianten: RohZeile[], drohung: RohZeile | null]

const zeile = (tiefe: number, [cp, pv, matt]: RohZeile): Analysezeile => ({ tiefe, ...(matt === undefined ? { cp: cp ?? 0 } : { matt }), pv: pv.split(' ') })

export function ausRoh([id, art, fenVorher, letzter, elo, tiefe, varianten, drohung]: RohAufgabe): Planaufgabe {
  return { id, art: art as PlanArt, fenVorher, letzter, elo, tiefe, varianten: varianten.map((v) => zeile(tiefe, v)), drohung: drohung && zeile(tiefe, drohung) }
}

let geladen: Promise<Planaufgabe[]> | null = null

export function ladePlanaufgaben(): Promise<Planaufgabe[]> {
  geladen ??= import('./stellungen.json').then((m) => (m.default as unknown as RohAufgabe[]).map(ausRoh))
  // Nach einem Netzfehler darf der nächste Versuch neu laden.
  geladen.catch(() => (geladen = null))
  return geladen
}

/** Der Zug des Gegners, mit dem die Aufgabe beginnt, und die Stellung danach. */
export function vorzugVon(a: Planaufgabe): Move {
  const zug = spieleUci(new Chess(a.fenVorher), a.letzter)
  if (!zug) throw new Error(`Aufgabe ${a.id}: ${a.letzter} geht nicht`)
  return zug
}

export interface Planfrage extends Pick<Lernfrage, 'optionen' | 'richtig' | 'irrtum'> {
  kurs: Kurs
  /** Wohin man schauen soll, bevor man antwortet. */
  blick: string
}

/** Ziel und Antworten zur Aufgabe. null nur, wenn die Daten nicht zur Berechnung passen. */
export function planfrageZu(a: Planaufgabe): Planfrage | null {
  const vorzug = vorzugVon(a)
  const k = kurs(vorzug.after, a.varianten, vorzug)
  const wahl = k?.ziel && antworten(vorzug.after, a.varianten, k.ziel)
  return k?.ziel && wahl ? { ...wahl, kurs: k, blick: BLICK[k.ziel.art] } : null
}

/** So viel Gewinnchance (Prozentpunkte) darf ein Zug kosten, um noch als Lösung zu gelten. */
export const SPIELRAUM = 3

export interface Zugprobe {
  gut: boolean
  bester: boolean
  /** Dient der Zug dem Plan, um den es geht? */
  passt: boolean
}

/** Beurteilt einen Zug, den Stockfish schon kennt. Für alle anderen muss er rechnen. */
export function bekannterZug(a: Planaufgabe, fen: string, zielId: string, uci: string): Zugprobe | null {
  const i = a.varianten.findIndex((v) => v.pv[0] === uci)
  if (i < 0) return null
  const verlust = gewinnVon(a.varianten[0]) - gewinnVon(a.varianten[i])
  return { gut: verlust <= SPIELRAUM, bester: i === 0, passt: dientZiel(fen, a.varianten[i], zielId) }
}

/** Verfolgt der erste Zug der Variante dieses Ziel? */
export function dientZiel(fen: string, variante: Analysezeile, zielId: string): boolean {
  return ziele(fen, [variante]).some((z) => z.ziel.id === zielId && z.gleich)
}

/** Drei Tipps zum Zug: die Figur suchen, die Figur zeigen, den Zug zeigen. */
export function zugtipps(a: Planaufgabe, fen: string, k: Kurs): { text: string; feld?: string; pfeil?: { von: string; nach: string } }[] {
  const zug = spieleUci(new Chess(fen), a.varianten[0].pv[0])
  if (!zug || !k.ziel) return []
  const rochade = zug.isKingsideCastle() || zug.isQueensideCastle()
  const art = { p: 'ein Bauer', n: 'ein Springer', b: 'ein Läufer', r: 'ein Turm', q: 'die Dame', k: 'der König' }[zug.piece]
  return [
    { text: rochade ? 'Dafür ziehen zwei Figuren auf einmal.' : `Dafür zieht ${art}.` },
    { text: rochade ? 'Es geht um deinen König und einen Turm.' : `Es ist ${DER[zug.piece]} auf ${zug.from}. Auf welchem Feld hilft ${zug.piece === 'q' ? 'sie' : 'er'} dem Plan?`, feld: zug.from },
    { text: `Der beste Zug ist: ${zugInWorten(zug)}.`, feld: zug.from, pfeil: { von: zug.from, nach: zug.to } },
  ]
}

// ---------- Auswahl und Fortschritt ----------

export interface PlanStand {
  versuche: number
  /** Versuche, bei denen Plan und Zug ohne Hilfe auf Anhieb stimmten. */
  richtig: number
  /** Kennungen der Stellungen, die mindestens einmal auf Anhieb gelungen sind. */
  geschafft: Set<string>
}

const versuche = (aktivitaeten: Aktivitaet[]) => aktivitaeten.filter((a) => a.typ === 'strategie' && a.raetselId)

export function planStand(aktivitaeten: Aktivitaet[]): Map<PlanArt, PlanStand> {
  const karte = new Map<PlanArt, PlanStand>(PLAN_ARTEN.map((art) => [art, { versuche: 0, richtig: 0, geschafft: new Set() }]))
  for (const a of versuche(aktivitaeten)) {
    const s = karte.get(a.thema as PlanArt)
    if (!s) continue
    s.versuche++
    if (!a.richtig) continue
    s.richtig++
    s.geschafft.add(a.raetselId!)
  }
  return karte
}

/** Welcher Plan als Nächstes geübt werden sollte: selten geübte und oft verfehlte zuerst. */
export function naechsterPlan(aktivitaeten: Aktivitaet[], arten: PlanArt[] = PLAN_ARTEN): PlanArt {
  const stand = planStand(aktivitaeten)
  const dran = (art: PlanArt) => {
    const s = stand.get(art)!
    return s.versuche * (0.5 + s.richtig / Math.max(1, s.versuche))
  }
  // Bei Gleichstand gilt die Reihenfolge der Liste: erst die Eröffnung, dann das Mittelspiel.
  return arten.reduce((a, b) => (dran(b) < dran(a) ? b : a))
}

/**
 * Die nächste Aufgabe. Bei gemischten Plänen bestimmt `naechsterPlan` die Art. Neue Stellungen haben
 * Vorrang, die klarsten zuerst (so sind die Daten geordnet). Danach kommen die, die zuletzt nicht geklappt haben.
 */
export function naechstePlanaufgabe(alle: Planaufgabe[], wahl: PlanArt | 'mix', aktivitaeten: Aktivitaet[], ausser?: string): Planaufgabe | null {
  const letzte = new Map<string, Aktivitaet>()
  for (const a of versuche(aktivitaeten)) letzte.set(a.raetselId!, a)
  const rest = alle.filter((a) => a.id !== ausser)
  const neu = rest.filter((a) => !letzte.has(a.id))
  // Solange es irgendwo neue Stellungen gibt, wiederholt die Mischung nichts.
  const vorrat = wahl === 'mix' && neu.length > 0 ? neu : rest
  if (vorrat.length === 0) return null
  const art = wahl === 'mix' ? naechsterPlan(aktivitaeten, PLAN_ARTEN.filter((x) => vorrat.some((a) => a.art === x))) : wahl
  const rang = (a: Planaufgabe) => {
    const v = letzte.get(a.id)
    return !v ? '0' : `${v.richtig ? 2 : 1}${v.zeit}`
  }
  return vorrat.filter((a) => a.art === art).sort((a, b) => rang(a).localeCompare(rang(b)))[0] ?? null
}
