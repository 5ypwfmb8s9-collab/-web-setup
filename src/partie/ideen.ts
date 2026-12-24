// Vorschläge für den Spieler: aus den besten Varianten von Stockfish werden bis zu drei Ideen.
import { Chess } from 'chess.js'
import { folgezuege, type Folgezug } from '../coach/folge'
import { formatBauern } from '../coach/sprache'
import type { Ergebnis } from '../engine/EngineClient'
import { gewinnVon } from '../engine/gewinn'
import type { Analysezeile } from '../engine/uci'

export interface Idee {
  zeile: Analysezeile
  folge: Folgezug[]
}

export interface Ideen {
  ideen: Idee[]
  /** Warum es nur eine Idee gibt, falls das so ist. */
  hinweis: string | null
}

/** So viel Gewinnchance (Prozentpunkte) darf eine Idee gegenüber der besten kosten. */
const ABSTAND = 8

/** Lohnt sich dieser Zug neben dem besten? Lässt er ein Matt aus, nicht, auch wenn er noch gewinnt. */
export function taugtAlsIdee(z: Analysezeile, beste: Analysezeile): boolean {
  if (beste.matt !== undefined && beste.matt > 0 && !(z.matt !== undefined && z.matt > 0)) return false
  return gewinnVon(z) >= gewinnVon(beste) - ABSTAND
}

export function ideenAus(fen: string, analyse: Pick<Ergebnis, 'varianten'>): Ideen {
  const [beste, ...weitere] = analyse.varianten
  if (!beste) return { ideen: [], hinweis: null }
  const ideen = [beste, ...weitere.filter((z) => taugtAlsIdee(z, beste))]
    .map((zeile) => ({ zeile, folge: folgezuege(fen, zeile.pv) }))
    .filter((i) => i.folge.length > 0)
  const legale = new Chess(fen).moves().length
  const hinweis = legale === 1
    ? 'Das ist dein einziger erlaubter Zug.'
    : ideen.length === 1 && weitere.length > 0 ? 'Alle anderen Züge sind deutlich schwächer.' : null
  return { ideen, hinweis }
}

/** Bewertung einer Variante in Worten für Anfänger lesbar: „+1,2“ oder „Matt in 3“. */
export function wertText(z: Pick<Analysezeile, 'cp' | 'matt'>): string {
  if (z.matt !== undefined) return z.matt > 0 ? `Matt in ${z.matt}` : `Matt gegen dich in ${-z.matt}`
  return formatBauern(z.cp ?? 0)
}

/** Wie steht der Spieler? Aus seiner Gewinnchance in Prozent. */
export function lageText(gewinn: number): string {
  if (gewinn >= 97) return 'Du stehst auf Gewinn'
  if (gewinn >= 78) return 'Du stehst klar besser'
  if (gewinn >= 60) return 'Du stehst besser'
  if (gewinn > 40) return 'Ausgeglichen'
  if (gewinn > 22) return 'Stockfish steht besser'
  if (gewinn > 3) return 'Stockfish steht klar besser'
  return 'Stockfish steht auf Gewinn'
}

/** Dasselbe als Zusatz zu „Du bist am Zug“. */
export function lageKurz(gewinn: number): string {
  if (gewinn >= 97) return 'du gewinnst'
  if (gewinn >= 78) return 'klarer Vorteil'
  if (gewinn >= 60) return 'leichter Vorteil'
  if (gewinn > 40) return 'ausgeglichen'
  if (gewinn > 22) return 'leichter Nachteil'
  if (gewinn > 3) return 'klarer Nachteil'
  return 'Stockfish gewinnt'
}
