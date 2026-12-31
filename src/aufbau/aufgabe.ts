// Die Stellungen von „Matt aufbauen“. Stockfish hat mit dem großen Netz vorab jeden Zug geprüft, auf den es ankommt:
// alle guten Aufbauzüge, die stärkste Antwort darauf und die verlockenden Züge, die scheitern.
import { Chess, type Color, type Move, type Square } from 'chess.js'
import { figurenAuf } from '../coach/profil'
import { spieleUci, uciVon } from '../game/notation'
import { abwehrzuege, kannMatt, mattplaene, type Mattplan, type Paar } from './bild'
import { wirkungen } from './wirkung'

/**
 * `zug`: Ein Aufbauzug genügt, dann droht Matt. `reihe`: Es braucht mindestens zwei.
 * `sofort`: Das Matt geht schon mit Schachs. `anders`: Der Angriff sieht gut aus, scheitert aber.
 */
export type Stellungsart = 'zug' | 'reihe' | 'sofort' | 'anders'

export interface Zugwert {
  uci: string
  /** Gewinnchance danach in Prozent. */
  gewinn: number
  /** So geht es laut Stockfish weiter, zuerst mit der Antwort des Gegners. */
  folge: string[]
  /** Führt der Aufbau über mehrere Züge: die geprüften Züge nach dieser Antwort. */
  danach?: Zugwert[]
}

export interface Aufbauaufgabe {
  id: string
  art: Stellungsart
  /** Bei `sofort` und `anders` das Bild, um das es am ehesten geht. */
  paar: Paar | null
  /** 0 ist am leichtesten. Gezählt aus Merkmalen der Stellung, siehe `schwere`. */
  schwere: number
  /** Nur ein Aufbauzug hält hier die Stellung. Dann ist die Frage „Lohnt sich das?“ fair. */
  klar: boolean
  /** Hier beginnt die Vorgeschichte aus der echten Partie. */
  start: string
  /** Die Züge bis zur Aufgabe, zuletzt der des Gegners. */
  vorher: string[]
  /** Das würde der Gegner spielen, wenn er gleich noch einmal ziehen dürfte. Leer, wenn es nicht eilt. */
  droht: string[]
  zuege: Zugwert[]
}

type RohZug = [uci: string, gewinn: number, folge: string, danach?: RohZug[]]
export type RohAufbau = [id: string, art: string, paar: string, schwere: number, klar: number, start: string, vorher: string, droht: string, zuege: RohZug[]]

const uciListe = (text: string) => (text ? text.split(' ') : [])
const zugwert = ([uci, gewinn, folge, danach]: RohZug): Zugwert => ({ uci, gewinn, folge: uciListe(folge), ...(danach && { danach: danach.map(zugwert) }) })

export function ausRoh([id, art, paar, schwere, klar, start, vorher, droht, zuege]: RohAufbau): Aufbauaufgabe {
  return {
    id, art: art as Stellungsart, paar: (paar || null) as Paar | null, schwere, klar: klar === 1, start,
    vorher: uciListe(vorher), droht: uciListe(droht), zuege: zuege.map(zugwert),
  }
}

/** Spielt Züge ab einer Stellung nach. */
export function spieleNach(fen: string, ucis: string[]): Move[] {
  const spiel = new Chess(fen)
  return ucis.map((u) => {
    const z = spieleUci(spiel, u)
    if (!z) throw new Error(`${u} geht nicht in ${spiel.fen()}`)
    return z
  })
}

/** So viele Prozentpunkte Gewinnchance darf ein Aufbauzug kosten. */
export const SPIELRAUM = 5

/** Ab so viel Gewinnchance, die der Gegner mit einem geschenkten Zug dazugewinnt, droht er wirklich etwas. */
const EILE = 20

/** Eilt es? `geschenkt`: Gewinnchance des Gegners, wenn er gleich noch einmal ziehen dürfte. `meine`: die eigene mit dem besten Zug. */
export const eiltEs = (geschenkt: number, meine: number) => geschenkt === 100 || geschenkt - (100 - meine) >= EILE

export type Probe = 'aufbau' | 'gut' | 'schlecht'

/** Was der geprüfte Zug wert ist. `aufbau`: Er droht Matt oder ist ein nötiger Schritt dorthin. */
export function probe(zuege: Zugwert[], fen: string, z: Zugwert): Probe {
  if (zuege[0].gewinn - z.gewinn > SPIELRAUM) return 'schlecht'
  return z.danach || drohtNach(fen, z.uci) ? 'aufbau' : 'gut'
}

/** Droht nach diesem Zug Matt in einem? Ein Schach ist keine stille Drohung. */
export function drohtNach(fen: string, uci: string): boolean {
  const zug = spieleUci(new Chess(fen), uci)
  return zug !== null && !/[+#]/.test(zug.san) && kannMatt(zug.after, zug.color)
}

export interface Loesung {
  wert: Zugwert
  zug: Move
  /** Das Matt, um das es geht. Bei mehreren Schritten das nach dem letzten. */
  plan: Mattplan
  /** Alle Züge bis zur Drohung, auch die Antworten des Gegners. */
  weg: Move[]
}

/** Tipps, Fragen und Urteile brauchen zu denselben Zügen immer wieder dieselben Lösungen. */
const gerechnet = new WeakMap<Zugwert[], { fen: string; alle: Loesung[] }>()

/** Alle richtigen Aufbauzüge, jeder mit dem Matt, das am Ende droht. Die sechs Aufbauten zuerst, sonst nach Stärke. */
export function loesungen(fen: string, zuege: Zugwert[]): Loesung[] {
  const bekannt = gerechnet.get(zuege)
  if (bekannt?.fen === fen) return bekannt.alle
  const alle = zuege.flatMap((wert) => {
    if (probe(zuege, fen, wert) !== 'aufbau') return []
    const zug = spieleUci(new Chess(fen), wert.uci)!
    if (!wert.danach) return [{ wert, zug, plan: mattplaene(zug.after, zug.color)[0], weg: [zug] }]
    const antwort = spieleUci(new Chess(zug.after), wert.folge[0])!
    const weiter = loesungen(antwort.after, wert.danach)[0]
    return weiter ? [{ wert, zug, plan: weiter.plan, weg: [zug, antwort, ...weiter.weg] }] : []
  })
  alle.sort((a, b) => Number(b.plan.paar !== null) - Number(a.plan.paar !== null) || b.wert.gewinn - a.wert.gewinn)
  gerechnet.set(zuege, { fen, alle })
  return alle
}

/** Die Aufbauzüge, nach denen eine Aufgabe fragt. Geht das Matt schon mit Schachs, ist kein ruhiger Zug gesucht, auch wenn er Matt droht. */
export const gesucht = (a: Aufbauaufgabe, fen: string, zuege: Zugwert[]): Loesung[] => (a.art === 'sofort' ? [] : loesungen(fen, zuege))

/** Kommt die Figur selbst dazu, macht sie nur den Weg frei, oder hilft ihr Zug auf andere Weise, zum Beispiel gegen einen Verteidiger? */
export type Rolle = 'dazu' | 'weg' | 'anders'

export function rolle(l: Loesung): Rolle {
  if ([l.plan.geber, l.plan.helfer, ...l.plan.weitere].some((f) => f?.feld === l.weg.at(-1)!.to || f?.feld === l.zug.to)) return 'dazu'
  // Die Probe: Nimmt man sie ganz vom Brett, muss dasselbe Matt schon gehen.
  const spiel = new Chess(l.zug.before)
  spiel.remove(l.zug.from)
  return l.weg.length === 1 && spieleUci(spiel, uciVon(l.plan.zug))?.san.endsWith('#') ? 'weg' : 'anders'
}

export type Vorhaben = 'angreifen' | 'heranholen' | 'anders'

/** Was hat man mit diesem Zug vor: jetzt Schach geben, eine Figur für den Angriff verbessern oder etwas anderes? */
export function vorhabenVon(zug: Move): Vorhaben {
  if (/[+#]/.test(zug.san)) return 'angreifen'
  return zug.piece !== 'k' && wirkungen(zug).length > 0 ? 'heranholen' : 'anders'
}

/** Die richtige Antwort auf „Lohnt sich der Aufbau?“. */
export const vorhabenBei = (art: Stellungsart): Vorhaben => (art === 'sofort' ? 'angreifen' : art === 'anders' ? 'anders' : 'heranholen')

/**
 * Wie schwer ist eine Stellung? Gezählt wird, was man im Kopf behalten muss. Das ist keine Wertungszahl, nur eine
 * Reihenfolge. Ob sie stimmt, zeigt die eigene Lösungsquote.
 */
export function schwere(fen: string, art: Stellungsart, zuege: Zugwert[], eilt: boolean): number {
  const alle = art === 'zug' || art === 'reihe' ? loesungen(fen, zuege) : []
  const beste = alle[0]
  const figuren = figurenAuf(new Chess(fen)).length
  let n = (eilt ? 1 : 0) + (figuren > 26 ? 1 : 0)
  if (!beste) return n + 2
  const ziel = new Chess(beste.zug.after)
  if (alle.length === 1) n++
  // Lässt sich die Figur schlagen, muss man das Opfer erst durchrechnen.
  if (ziel.attackers(beste.zug.to, ziel.turn()).length > 0) n += 2
  if (beste.plan.weitere.length > 0) n++
  if (beste.plan.paar === null) n += 2
  // Ein eigener Stein räumt nur den Weg: Das sieht man schwerer als eine Figur, die herankommt.
  if (!beste.weg.some((z) => z.color === beste.zug.color && [beste.plan.geber.feld, beste.plan.helfer?.feld].includes(z.to))) n++
  return n + (beste.weg.length - 1) * 1.5
}

export const beteiligte = (plan: Mattplan): { mattfeld: Square; figuren: Square[] } => ({
  mattfeld: plan.mattfeld, figuren: [plan.geber, ...(plan.helfer ? [plan.helfer] : []), ...plan.weitere].map((f) => f.feld),
})

/** Kann der Gegner das Matt noch verhindern? */
export const laesstSichAbwehren = (nachZug: string, plan: Mattplan): boolean => abwehrzuege(nachZug, plan).length > 0

export const uciIn = (zuege: Zugwert[], zug: { from: string; to: string; promotion?: string }): Zugwert | undefined => zuege.find((z) => z.uci === uciVon(zug))

export const gegnerName = (ich: Color) => (ich === 'w' ? 'Schwarz' : 'Weiß')

let geladen: Promise<Aufbauaufgabe[]> | null = null

export function ladeAufbauten(): Promise<Aufbauaufgabe[]> {
  geladen ??= import('./aufgaben.json').then((m) => (m.default as unknown as RohAufbau[]).map(ausRoh))
  // Nach einem Netzfehler darf der nächste Versuch neu laden.
  geladen.catch(() => (geladen = null))
  return geladen
}
