// Merkt sich die eigenen Fehler aus Partien gegen Stockfish und legt sie in wachsenden Abständen
// wieder vor. Reine Funktionen. Alles stammt aus der Bewertung des Zugs durch Stockfish.
import { Chess, type Color, type Move } from 'chess.js'
import { SCHLECHT, type Zugurteil } from '../coach/einstufung'
import { materialbilanz } from '../coach/material'
import { kennung } from '../eroeffnung/kennung'
import { uciVon } from '../game/notation'

export type Muster = 'mattZugelassen' | 'mattVerpasst' | 'eingestellt' | 'gewinnVerpasst' | 'eroeffnung' | 'endspiel' | 'stellung'

export interface Eigenfehler {
  id: string
  /** Stellung vor dem Fehler. */
  fen: string
  farbe: Color
  /** Der gespielte Zug. */
  uci: string
  san: string
  /** Der Zug des Gegners davor. */
  davor: { fen: string; uci: string } | null
  urteil: Zugurteil
  muster: Muster
  zeit: string
  /** Partien, in denen genau dieser Fehler vorkam. */
  partien: string[]
  /** Wie oft hintereinander ohne Hilfe gelöst. */
  stufe: number
  /** Ab dann steht die Stellung wieder an. */
  faellig: string
}

export const MUSTER: Record<Muster, { titel: string; text: string; uebung: string; zu: string }> = {
  eingestellt: { titel: 'Material verloren', text: 'Prüf vor jedem Zug, was der Gegner danach schlagen kann.', uebung: 'Hängende Figuren üben', zu: '/aufgaben/t/hangingPiece' },
  gewinnVerpasst: { titel: 'Materialgewinn übersehen', text: 'Schau zuerst nach Schach, Schlagen und Drohungen.', uebung: 'Gabeln üben', zu: '/aufgaben/t/fork' },
  mattZugelassen: { titel: 'Matt zugelassen', text: 'Frag dich, welche Schachgebote der Gegner nach deinem Zug hat.', uebung: 'Verteidigung üben', zu: '/aufgaben/t/defensiveMove' },
  mattVerpasst: { titel: 'Matt übersehen', text: 'Geh jedes Schachgebot durch, wenn der gegnerische König eng steht.', uebung: 'Matt in 2 üben', zu: '/aufgaben/t/mateIn2' },
  eroeffnung: { titel: 'Eröffnung', text: 'Der Fehler kam in den ersten zehn Zügen. Entwickle deine Figuren und bring den König in Sicherheit.', uebung: 'Eröffnungen lernen', zu: '/lernen/eroeffnungen' },
  endspiel: { titel: 'Endspiel', text: 'Mit wenigen Figuren zählt jeder Schritt von König und Bauern.', uebung: 'Endspiele üben', zu: '/aufgaben/t/endgame' },
  stellung: { titel: 'Plan und Stellung', text: 'Deine Stellung wurde schlechter. Überleg dir vor dem Zug einen Plan.', uebung: 'Pläne üben', zu: '/aufgaben/plan/mix' },
}

/** So viele Tage später kommt die Stellung wieder. Nach dem letzten Mal gilt sie als gelernt. */
export const ABSTAENDE = [1, 3, 7, 21]
const HOECHSTENS = 300
const TAG = 86_400_000

export const gelernt = (f: Eigenfehler) => f.stufe >= ABSTAENDE.length

export function musterVon(fen: string, uci: string, u: Zugurteil, farbe: Color): Muster {
  if (u.mattNachher !== null && u.mattNachher < 0 && !(u.mattVorher !== null && u.mattVorher < 0)) return 'mattZugelassen'
  if (u.mattVorher !== null && u.mattVorher > 0 && !(u.mattNachher !== null && u.mattNachher > 0)) return 'mattVerpasst'
  const gespielt = materialbilanz(fen, [uci, ...u.folge], farbe).wert
  const beste = materialbilanz(fen, u.besteFolge, farbe).wert
  if (gespielt < 0 && beste > gespielt) return 'eingestellt'
  if (beste > 0 && beste > gespielt) return 'gewinnVerpasst'
  const figuren = new Chess(fen).board().flat().filter((f) => f && f.type !== 'p' && f.type !== 'k').length
  if (figuren <= 4) return 'endspiel'
  return Number(fen.split(' ')[5]) <= 10 ? 'eroeffnung' : 'stellung'
}

/** Kleine Ungenauigkeiten sind keine Übung wert. */
export function istLehrreich(u: Zugurteil): boolean {
  return SCHLECHT.includes(u.bewertung) && u.bewertung !== 'ungenau' && u.bestzug !== null
}

export function merke(liste: Eigenfehler[], { zug, davor, urteil, partie, jetzt }: { zug: Move; davor: Move | null; urteil: Zugurteil; partie: string; jetzt: Date }): Eigenfehler[] {
  if (!istLehrreich(urteil)) return liste
  const id = kennung(zug.before)
  const alt = liste.find((f) => f.id === id)
  if (alt) {
    if (alt.partien.includes(partie)) return liste
    // Derselbe Fehler noch einmal: Die Übung beginnt von vorn.
    return liste.map((f) => (f === alt ? { ...f, partien: [...f.partien, partie], stufe: 0, faellig: jetzt.toISOString() } : f))
  }
  const uci = uciVon(zug)
  const neu: Eigenfehler = {
    id, fen: zug.before, farbe: zug.color, uci, san: zug.san,
    davor: davor && { fen: davor.before, uci: uciVon(davor) },
    urteil: { ...urteil, besteFolge: urteil.besteFolge.slice(0, 10), folge: urteil.folge.slice(0, 8) },
    muster: musterVon(zug.before, uci, urteil, zug.color),
    zeit: jetzt.toISOString(), partien: [partie], stufe: 0, faellig: jetzt.toISOString(),
  }
  const alle = [...liste, neu]
  if (alle.length <= HOECHSTENS) return alle
  // Platz schaffen: zuerst Gelerntes, sonst das Älteste.
  const weg = alle.find(gelernt) ?? alle[0]
  return alle.filter((f) => f !== weg)
}

/** `sauber`: ohne Tipp, ohne Lösung und beim ersten Versuch. */
export function nachUebung(liste: Eigenfehler[], id: string, sauber: boolean, jetzt: Date): Eigenfehler[] {
  return liste.map((f) => {
    if (f.id !== id) return f
    const stufe = sauber ? f.stufe + 1 : 0
    return { ...f, stufe, faellig: new Date(jetzt.getTime() + ABSTAENDE[Math.max(0, stufe - 1)] * TAG).toISOString() }
  })
}

/** Was heute ansteht: häufige und teure Fehler zuerst. */
export function faellige(liste: Eigenfehler[], jetzt: Date): Eigenfehler[] {
  const heute = jetzt.toISOString()
  return liste.filter((f) => !gelernt(f) && f.faellig <= heute).sort((a, b) => b.partien.length - a.partien.length || b.urteil.verlust - a.urteil.verlust)
}

/** Welche Art Fehler kommt wie oft vor? Die häufigste zuerst. */
export function haeufigkeit(liste: Eigenfehler[]): { muster: Muster; anzahl: number }[] {
  const zahl = new Map<Muster, number>()
  for (const f of liste) zahl.set(f.muster, (zahl.get(f.muster) ?? 0) + f.partien.length)
  return [...zahl].map(([muster, anzahl]) => ({ muster, anzahl })).sort((a, b) => b.anzahl - a.anzahl)
}
