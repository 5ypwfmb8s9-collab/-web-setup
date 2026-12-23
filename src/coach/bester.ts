// Warum ist der beste Zug der beste, und was hat der Gegner vor? Beides aus den Varianten von Stockfish.
import type { Chess, Color, Move, Square } from 'chess.js'
import { gewinnVon } from '../engine/gewinn'
import type { Analysezeile } from '../engine/uci'
import { sanDeutsch, zugInWorten } from '../game/notation'
import { mitZiel } from './bezug'
import { alsSatz } from './fakten'
import { folgezuege, gepruefteFakten, type Folgezug } from './folge'
import { differenz, materialText, materialbilanz, mitZugrecht } from './material'
import { prozent, zuegeText } from './sprache'
import type { Kurs } from './strategie'
import { folgenUnterschied } from './vergleich'

export interface BesterZug {
  zug: Move
  /** Was der Zug auf dem Brett bewirkt, zuerst das, was dem Ziel des Plans dient. */
  wirkung: string
  /** Nennt die Wirkung einen Bezug zum Ziel? */
  dientZiel: boolean
  /** Womit der Plan weitergeht, wenn der Zug erst etwas anderes erledigt. */
  weiter: string | null
  /** Was ihn vom zweitbesten Zug unterscheidet. null, wenn es keinen zweiten gibt. */
  vergleich: string | null
}

/** So nah beieinander (Prozentpunkte) sind zwei Züge gleich gut. */
const GLEICH = 2

type Plan = Pick<Kurs, 'zuerst' | 'ziel' | 'wege'>

function wirkungVon(zug: Move, folge: string[], vorzug: Move | null, gewinn: number, plan: Plan | null): { text: string; dientZiel: boolean } {
  const fakten = gepruefteFakten(zug, folge, vorzug, { gewinn })
  // Drängt etwas anderes, geht es beim ersten Zug darum und noch nicht um den Plan.
  const mit = plan?.ziel && !plan.zuerst ? mitZiel(fakten, zug, plan.ziel) : { fakten, genannt: false }
  return { text: alsSatz(mit.fakten), dientZiel: mit.genannt }
}

const WANN = ['', 'danach', 'im übernächsten Zug']

/** Der nächste eigene Zug der besten Variante, der dem Ziel dient. */
function planSchritt(folge: Folgezug[], plan: Plan): string | null {
  const weg = plan.wege[0]
  const i = weg ? folge.findIndex((f, n) => n > 0 && f.zug.from === weg.von && f.zug.to === weg.nach) : -1
  return i > 0 ? `Dein Plan geht ${WANN[i / 2] ?? 'etwas später'} weiter: ${zugInWorten(folge[i].zug)}.` : null
}

/** Mit `plan` nennt die Begründung zuerst, was der Zug für das Ziel tut. */
export function besterZug(fen: string, varianten: Analysezeile[], vorzug: Move | null = null, plan: Plan | null = null): BesterZug | null {
  const [beste, zweite] = varianten
  const folge = beste && folgezuege(fen, beste.pv)
  if (!folge?.[0]) return null
  const zug = folge[0].zug
  const { text, dientZiel } = wirkungVon(zug, folge.slice(1).map((f) => f.uci), vorzug, gewinnVon(beste), plan)
  const zweiter = zweite && folgezuege(fen, zweite.pv)[0]
  return {
    zug, wirkung: text, dientZiel,
    weiter: plan?.ziel && !dientZiel ? planSchritt(folge, plan) : null,
    vergleich: zweiter ? vergleiche(fen, beste, zweite, zweiter.zug, vorzug, plan) : null,
  }
}

function vergleiche(fen: string, beste: Analysezeile, zweite: Analysezeile, zug: Move, vorzug: Move | null, plan: Plan | null): string {
  const ich = zug.color
  const san = sanDeutsch(zug.san)
  const [a, b] = [gewinnVon(beste), gewinnVon(zweite)]
  if (beste.matt !== undefined && beste.matt > 0 && !(zweite.matt !== undefined && zweite.matt > 0)) return `Mit ${san} hättest du kein Matt mehr.`
  if (zweite.matt !== undefined && zweite.matt < 0 && !(beste.matt !== undefined && beste.matt < 0)) return `Nach ${san} könnte der Gegner ${zuegeText(-zweite.matt)} matt setzen.`
  if (a - b < GLEICH) return `Genauso gut ist ${san}: ${wirkungVon(zug, zweite.pv.slice(1), vorzug, b, plan).text}`
  const weniger = differenz(materialbilanz(fen, beste.pv, ich), materialbilanz(fen, zweite.pv, ich))
  if (weniger.wert >= 1) return `Mit ${san}, dem zweitbesten Zug, hättest du am Ende ${materialText(weniger.arten)} weniger.`
  const lang = folgenUnterschied(fen, beste.pv, zweite.pv, ich)[0]
  const zahl = `${prozent(b)} statt ${prozent(a)} Prozent Gewinnchance`
  return lang ? `Zweitbester Zug wäre ${san} mit ${zahl}. ${lang.dagegen}` : `Zweitbester Zug wäre ${san} mit ${zahl}.`
}

// ---------- Die Absicht des Gegners ----------

export interface Absicht {
  zug: Move
  von: Square
  nach: Square
  /** Ohne Gegenwehr würde sich die Stellung deutlich verschlechtern. */
  droht: boolean
  text: string
}

/** Ab so viel Gewinnchance (Prozentpunkte) ist die Absicht eine Drohung. */
const DROHUNG = 12

/** Die Stellung, als wäre der Gegner noch einmal am Zug. null im Schach, dann gibt es diese Frage nicht. */
export function stellungFuerDrohung(spiel: Chess): string | null {
  if (spiel.isCheck()) return null
  const gegner: Color = spiel.turn() === 'w' ? 'b' : 'w'
  const fen = mitZugrecht(spiel, gegner)?.fen()
  return fen ?? null
}

/**
 * Was würde der Gegner spielen, wenn du nichts dagegen tust? `drohung` ist seine beste Variante aus
 * der Stellung von `stellungFuerDrohung`, `beste` deine beste Variante aus der echten Stellung.
 */
export function absicht(fen: string, drohung: Analysezeile, beste: Analysezeile): Absicht | null {
  const folge = folgezuege(fen, drohung.pv)
  const erster = folge[0]
  if (!erster) return null
  const zug = erster.zug
  const san = sanDeutsch(zug.san)
  const schaden = gewinnVon(drohung) - (100 - gewinnVon(beste))
  const grund = { zug, von: zug.from, nach: zug.to }
  if (drohung.matt !== undefined && drohung.matt > 0) {
    return { ...grund, droht: true, text: drohung.matt === 1 ? `Stockfish droht matt mit ${san}.` : `Stockfish droht, ${zuegeText(drohung.matt)} matt zu setzen. Es beginnt mit ${san}.` }
  }
  const satz = alsSatz(gepruefteFakten(zug, folge.slice(1).map((f) => f.uci), null, { gegnerZieht: true, gewinn: gewinnVon(drohung) }))
  const droht = schaden >= DROHUNG
  return { ...grund, droht, text: `${droht ? `Stockfish droht ${san}` : `Stockfish möchte ${san} spielen`}. ${satz}` }
}
