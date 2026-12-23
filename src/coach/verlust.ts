// Erklärt einen Materialverlust so, wie ein Mensch es sagen würde: Welche Figur geht verloren,
// wer schlägt sie, warum ging das, und was bekommst du dafür? Alles wird auf dem Brett
// nachgeprüft, die Züge des Gegners stammen aus der Fortsetzung von Stockfish.
import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import { sanDeutsch, spieleUci } from '../game/notation'
import { WERT, beute, beuteTrotzSchach, differenz, materialbilanz, ohneLeichtfigurentausch, tauschText, tauschgewinn, umgekehrt, type Bilanz } from './material'
import { DEINEN, DEIN, DEM, DEN, DER, EINEN, anzahl, gross, liste } from './sprache'

/** Warum der Gegner die Figur schlagen kann. */
export type Verlustgrund = 'selbst' | 'geschlagen' | 'uebersehen' | 'deckung' | 'linie' | 'imweg' | 'direkt'

export interface Verlust {
  text: string
  /** Schon der nächste Zug des Gegners holt die Figur. Sonst null, dann führt eine Zugfolge dorthin. */
  grund: Verlustgrund | null
}

const ARTEN = ['q', 'r', 'b', 'n', 'p'] as const
/** Läufer und Springer zählen gemeinsam: Beide sind etwa drei Bauern wert. */
const GRUPPEN: PieceSymbol[][] = [['q'], ['r'], ['b', 'n'], ['p']]
type Bestand = Bilanz['arten']
const summe = (arten: Bestand, gruppe: PieceSymbol[]) => gruppe.reduce((s, a) => s + arten[a as keyof Bestand], 0)
const IHN = (figur: PieceSymbol) => (figur === 'q' ? 'sie' : 'ihn')
const ER = (figur: PieceSymbol) => (figur === 'q' ? 'Sie' : 'Er')

interface Schlag {
  zug: Move
  feld: Square
  /** Die Züge des Gegners bis dahin, der Schlagzug zuletzt. */
  weg: string[]
  /** Was du im selben Abtausch bekommst: mit dem eigenen Zug davor und beim Zurückschlagen. */
  dafuer: PieceSymbol[]
}

/** Der Zug, mit dem die Figur endgültig verschwindet. Ein Abtausch auf dem Weg dorthin zählt nicht. */
function entscheidenderSchlag(zug: Move, folge: string[], gruppe: PieceSymbol[], bis: number): Schlag | null {
  const spiel = new Chess(zug.before)
  const zahl = () => spiel.board().flat().reduce((s, f) => s + (!f || !gruppe.includes(f.type) ? 0 : f.color === zug.color ? 1 : -1), 0)
  const start = zahl()
  const weg: string[] = []
  let schlag: Schlag | null = null
  let nr = 0
  /** Die Figur, die geschlagen hat, steht noch da. */
  let steht = false
  let davor: Move | null = null
  for (const [i, uci] of [zug.lan, ...folge].slice(0, bis + 1).entries()) {
    const z = spieleUci(spiel, uci)
    if (!z) break
    if (z.color !== zug.color) weg.push(sanDeutsch(z.san))
    if (schlag) {
      // Holt ein eigener Zug dasselbe zurück, war es nur ein Abtausch, auch nach einem Zwischenzug.
      // Schlägt der nächste Zug woanders und der Gegner wieder zurück, ist das ein zweiter Abtausch
      // und ändert daran nichts.
      const hier = steht && z.color === zug.color && z.to === schlag.zug.to
      const zurueck = z.captured && (hier || (i === nr + 1 && tauschgewinn(new Chess(z.after), z.to) === 0))
      if (z.from === schlag.zug.to || hier) steht = false
      if (zurueck && zahl() >= start) schlag = null
      else if (zurueck) schlag.dafuer.push(z.captured!)
    } else if (zahl() < start && i > 0 && z.color !== zug.color && z.captured && gruppe.includes(z.captured)) {
      schlag = { zug: z, feld: (z.isEnPassant() ? `${z.to[0]}${z.from[1]}` : z.to) as Square, weg: [...weg], dafuer: davor?.captured ? [davor.captured] : [] }
      nr = i
      steht = true
    }
    davor = z
  }
  return schlag
}

/** Was der eigene Zug damit zu tun hat, dass die Figur auf `feld` jetzt zu haben ist. */
function warumMoeglich(zug: Move, schlag: Schlag): { grund: Verlustgrund; decker: Square } {
  const { feld } = schlag
  const einfach = (grund: Verlustgrund) => ({ grund, decker: zug.from })
  if (feld === zug.to) return einfach(zug.captured ? 'geschlagen' : 'selbst')
  const vorher = new Chess(zug.before)
  const nachher = new Chess(zug.after)
  const gegner = schlag.zug.color
  // Der Turm kann bei der Rochade gerade erst auf das Feld gekommen sein.
  if (vorher.get(feld)?.type !== nachher.get(feld)?.type || vorher.get(feld)?.color !== zug.color) return einfach('direkt')
  if (!vorher.attackers(feld, gegner).includes(schlag.zug.from)) return einfach('linie')
  if ((vorher.isCheck() ? beuteTrotzSchach : beute)(vorher, gegner).some((b) => b.feld === feld)) return einfach('uebersehen')
  const davor = vorher.attackers(feld, zug.color)
  const danach = nachher.attackers(feld, zug.color)
  if (davor.includes(zug.from) && !danach.includes(zug.to)) return einfach('deckung')
  const decker = davor.find((d) => d !== zug.from && !danach.includes(d))
  if (!decker) return einfach('direkt')
  // Bei der Rochade verlässt auch der Turm sein Feld. Sonst steht der Beschützer noch da.
  return { grund: nachher.get(decker) ? 'imweg' : 'deckung', decker }
}

function sofortSatz(zug: Move, schlag: Schlag): { grund: Verlustgrund; text: string } {
  const { grund, decker } = warumMoeglich(zug, schlag)
  const { feld } = schlag
  const figur = schlag.zug.captured!
  const er = `${DER[schlag.zug.piece]} auf ${schlag.zug.from}`
  const jetzt = `Jetzt schlägt ${IHN(figur)} ${er}.`
  switch (grund) {
    case 'selbst':
    case 'geschlagen':
      return { grund, text: `${gross(DEIN[figur])} geht verloren: ${gross(er)} schlägt ${IHN(figur)}${schlag.zug.isEnPassant() ? ' en passant' : ` auf ${feld}`}.` }
    case 'uebersehen':
      return { grund, text: `${gross(DEIN[figur])} auf ${feld} war schon vor deinem Zug angegriffen. ${jetzt}` }
    case 'deckung':
      return { grund, text: `Auf ${decker} hat ${DEIN[new Chess(zug.before).get(decker)!.type]} ${DEN[figur]} auf ${feld} gedeckt. ${jetzt}` }
    case 'linie':
      return { grund, text: `Damit machst du ${DEM[schlag.zug.piece]} auf ${schlag.zug.from} den Weg frei: ${ER(schlag.zug.piece)} schlägt ${DEINEN[figur]} auf ${feld}.` }
    case 'imweg': {
      const helfer = new Chess(zug.after).get(decker)!.type
      return { grund, text: `${gross(DEIN[zug.piece])} steht auf ${zug.to} im Weg: ${gross(DER[helfer])} auf ${decker} deckt ${DEN[figur]} auf ${feld} nicht mehr. ${jetzt}` }
    }
    default:
      return { grund, text: `${gross(er)} schlägt ${DEINEN[figur]} auf ${feld}.` }
  }
}

/** Schlägt der Gegner sofort, zählt genau dieser Abtausch: „Dafür bekommst du nur einen Bauern.“ */
function abtausch(schlag: Schlag, amEnde: number): string {
  const weg = WERT[schlag.zug.captured!]
  const dafuer = schlag.dafuer.reduce((s, f) => s + WERT[f], 0)
  const mehr = -amEnde - (weg - dafuer) >= 3 ? ' Danach verlierst du noch mehr Material.' : ''
  // Holt die Zugfolge später woanders etwas zurück, wäre „nur“ oder „nichts“ zu hart.
  if (dafuer >= weg || -amEnde < weg - dafuer) return mehr
  const arten = ARTEN.map((a) => [a, schlag.dafuer.filter((f) => f === a).length] as const).filter(([, n]) => n > 0)
  if (arten.length > 0) return ` Dafür bekommst du nur ${liste(arten.map(([a, n]) => anzahl(a, n)))}.${mehr}`
  // Könntest du zurückschlagen und die Zugfolge tut es nicht, wäre „nichts“ auf dem Brett nicht zu verstehen.
  return weg >= 3 && tauschgewinn(new Chess(schlag.zug.after), schlag.zug.to) === 0 ? ` Dafür bekommst du nichts.${mehr}` : mehr
}

/** Was am Ende der Zugfolge dazukommt oder dagegensteht. */
function gegenwert(roh: Bestand, gruppe: PieceSymbol[]): string {
  const arten = ohneLeichtfigurentausch(roh)
  // Von der verlorenen Figur fehlt schon eine, die übrigen zählen extra.
  const rest = { ...arten }
  const eine = ARTEN.find((a) => gruppe.includes(a) && rest[a] < 0)
  if (eine) rest[eine]++
  const weitere = ARTEN.filter((a) => rest[a] < 0)
  if (weitere.reduce((s, a) => s - rest[a] * WERT[a], 0) >= 3) return ` Danach verlierst du auch noch ${liste(weitere.map((a) => anzahl(a, -rest[a])))}.`
  const dafuer = ARTEN.filter((a) => rest[a] > 0)
  return dafuer.length > 0 ? ` Dafür bekommst du nur ${liste(dafuer.map((a) => anzahl(a, rest[a])))}.` : ''
}

/**
 * Der Verlust durch `zug`, verglichen mit der besten Fortsetzung. null, wenn der Zug nicht mehr
 * kostet als der beste. `genannt`: Die erste Antwort des Gegners steht schon im Satz davor.
 */
export function verlustDurch(zug: Move, folge: string[], beste: Bilanz, genannt: boolean): Verlust | null {
  const gespielt = materialbilanz(zug.before, [zug.lan, ...folge], zug.color)
  if (beste.wert - gespielt.wert < 1 || gespielt.wert >= 0) return null
  const allgemein: Verlust = {
    grund: null,
    text: beste.wert < 0 ? `Bei bestem Spiel des Gegners verlierst du noch mehr als mit dem besten Zug: ${tauschText(differenz(beste, gespielt).arten)}.`
      : `Bei bestem Spiel des Gegners verlierst du ${tauschText(umgekehrt(gespielt.arten))}.`,
  }
  const schlaege = GRUPPEN.map((gruppe) => ({ gruppe, schlag: entscheidenderSchlag(zug, folge, gruppe, gespielt.bis ?? 0) }))
  // Nur Figuren, die mit dem besten Zug geblieben wären. Eine Figur, die sofort weg ist, zählt zuerst,
  // auch wenn später etwas Gleichwertiges zurückkommt und am Ende etwas anderes fehlt. Ein Bauer nicht:
  // Geht danach ein Turm verloren, ist der die Nachricht.
  const fehlt = schlaege.filter(({ gruppe: g }) => summe(gespielt.arten, g) < (beste.wert < 0 ? Math.min(0, summe(beste.arten, g)) : 0))
  const sofort = (s: (typeof schlaege)[number]) => s.gruppe[0] !== 'p' && s.schlag?.weg.length === 1
  const { gruppe, schlag } = fehlt.find(sofort) ?? (beste.wert < 0 ? undefined : schlaege.find(sofort)) ?? fehlt[0] ?? { gruppe: undefined, schlag: null }
  if (!gruppe) return allgemein
  if (!schlag) {
    const neu = gruppe[0] === 'q' ? umwandlung(zug, folge, gespielt.bis ?? 0) : null
    return neu ? { grund: null, text: `Der Gegner bringt einen Bauern durch und holt sich mit ${neu} eine neue Dame.` } : allgemein
  }
  const { weg } = schlag
  if (weg.length === 1) {
    const { grund, text } = sofortSatz(zug, schlag)
    return { grund, text: text + abtausch(schlag, gespielt.wert) }
  }
  if (weg.length > 3) return allgemein
  const ende = `mit ${weg.at(-1)} ${EINEN[schlag.zug.captured!]}`
  const text = genannt
    ? `${weg.length === 2 ? 'Danach' : `Nach ${weg[1]}`} holt sich der Gegner ${ende}.`
    : `Der Gegner spielt ${liste(weg.slice(0, -1))} und holt sich dann ${ende}.`
  return { grund: null, text: text + gegenwert(gespielt.arten, gruppe) }
}

function umwandlung(zug: Move, folge: string[], bis: number): string | null {
  const spiel = new Chess(zug.after)
  for (const uci of folge.slice(0, bis)) {
    const z = spieleUci(spiel, uci)
    if (!z) return null
    if (z.color !== zug.color && z.promotion === 'q') return sanDeutsch(z.san)
  }
  return null
}
