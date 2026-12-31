// Wo hättest du in deiner eigenen Partie einen Angriff aufbauen können? Gesucht wird in der fertigen Auswertung von
// Stockfish. Gefunden wird nur, was sich auf dem Brett nachweisen lässt.
import { Chess, type Color, type Move } from 'chess.js'
import type { PartieAnalyse, ZugAnalyse } from '../analyse/partie'
import { gewinnVon } from '../engine/gewinn'
import type { Ergebnis } from '../engine/EngineClient'
import { DEIN, gross } from '../coach/sprache'
import { uciVon, zugInWorten } from '../game/notation'
import { andere } from '../coach/profil'
import { SPIELRAUM, drohtNach, eiltEs, loesungen, spieleNach, vorhabenVon, type Aufbauaufgabe, type Vorhaben, type Zugwert } from './aufgabe'
import { amZugWaere, kannMatt, type Paar } from './bild'

/**
 * `drohung`: Eine Mattdrohung war möglich. `helfer`: Eine Figur hätte rechtzeitig kommen können.
 * `reihenfolge`: Der richtige Zug kam einen Zug zu spät. `verfrueht`: Der Angriff kam zu früh.
 */
export type Fund = 'drohung' | 'helfer' | 'reihenfolge' | 'verfrueht'

export interface EigenerAufbau {
  id: string
  fund: Fund
  paar: Paar | null
  /** Stellung vor dem letzten Zug des Gegners, dazu dieser Zug. */
  start: string
  davor: string
  /** Was der Gegner drohte, von Stockfish geprüft. Leer, wenn es nicht eilte. */
  droht: string[]
  /** Der beste Zug zuerst, dein Zug aus der Partie zuletzt. */
  zuege: Zugwert[]
  /** Kein ganz anderer Plan ist fast gleich gut. Nur dann lässt sich „angreifen oder warten?“ fragen. */
  klar: boolean
  /** Aus dieser Partie, vor diesem Halbzug (ab 0). */
  partie: string
  halbzug: number
  /** Wann die Stellung gefunden wurde. */
  zeit: string
}

/** Weniger Verlust ist kein Fehler, sondern ein anderer Plan. */
const LOHNT = { verpasst: 8, verfrueht: 15 }
const HOECHSTENS = 60
/** So viele mögliche Drohungen prüft Stockfish je Partie höchstens noch nach. */
const PRUEFUNGEN = 8

const ruhig = (z: Move) => !z.captured && !z.promotion && !/[+#]/.test(z.san) && z.piece !== 'k'
/** Mit wenigen Figuren ist es ein Endspiel und kein Königsangriff mehr. */
const mittelspiel = (fen: string) => fen.split(' ')[0].replace(/[^qrbnQRBN]/g, '').length > 6

/** Ein ruhiger Zug, nach dem Matt gedroht hätte. Stockfish hat ihn nachgerechnet. */
export interface Drohung {
  halbzug: number
  wert: Zugwert
}

/**
 * Sucht in der ganzen Partie die Züge, die Matt gedroht hätten, und lässt Stockfish sie prüfen. `pruefe` bewertet die
 * Stellung nach dem Zug `uci` statt des gespielten. Zwischen den Stellungen bekommt die Oberfläche Zeit.
 */
export async function pruefeDrohungen(a: Pick<PartieAnalyse, 'zuege'>, ich: Color, vorgabe: number, pruefe: (halbzug: number, uci: string) => Promise<Ergebnis | null>, abbruch: () => boolean = () => false): Promise<Drohung[]> {
  const funde: Drohung[] = []
  let anzahl = 0
  /** Das Matt, das schon beim letzten eigenen Zug zu drohen war, zählt nicht noch einmal. */
  let zuletzt = new Set<string>()
  for (const z of a.zuege) {
    if (z.farbe !== ich || z.halbzug < vorgabe) continue
    await new Promise((weiter) => setTimeout(weiter))
    if (abbruch()) return funde
    const spiel = new Chess(z.fen)
    // Hast du selbst gedroht oder ging es schon um Matt, gab es hier nichts aufzubauen.
    if (z.gewinnVorher < 35 || spiel.isCheck() || !mittelspiel(z.fen) || kannMatt(z.fen, ich) || drohtNach(z.fen, z.uci)) {
      zuletzt = new Set()
      continue
    }
    const zuege = spiel.moves({ verbose: true }).filter((m) => ruhig(m) && uciVon(m) !== z.bestzug && drohtNach(z.fen, uciVon(m)))
    const neu = zuege.filter((m) => !zuletzt.has(uciVon(m)))
    zuletzt = new Set(zuege.map(uciVon))
    for (const m of neu.slice(0, 2)) {
      if (anzahl++ >= PRUEFUNGEN) return funde
      const v = (await pruefe(z.halbzug, uciVon(m)))?.varianten[0]
      if (!v || abbruch()) continue
      const wert: Zugwert = { uci: uciVon(m), gewinn: 100 - gewinnVon(v), folge: v.pv.slice(0, 6) }
      if (z.gewinnVorher - wert.gewinn <= SPIELRAUM) funde.push({ halbzug: z.halbzug, wert })
    }
  }
  return funde
}

/** Was Stockfish nach der eigentlichen Auswertung noch für „Matt aufbauen“ gerechnet hat. */
export interface Nachpruefung {
  drohungen: Drohung[]
  /** Was der Gegner vor diesem Halbzug drohte. Leer: Es eilte nicht. Fehlt eine Stellung, ist sie nicht geprüft. */
  gegner: Record<number, string[]>
}

export interface Rechner {
  /** Bewertet die Stellung, wenn vor diesem Halbzug `uci` statt des gespielten Zugs gekommen wäre. */
  zug: (halbzug: number, uci: string) => Promise<Ergebnis | null>
  stellung: (fen: string) => Promise<Ergebnis | null>
}

/** Sucht mögliche Mattdrohungen und prüft in jeder gefundenen Stellung, ob es eilte. null: abgebrochen oder ohne Stockfish. */
export async function pruefeNach(a: Pick<PartieAnalyse, 'zuege'>, zuege: Move[], ich: Color, vorgabe: number, rechner: Rechner, abbruch: () => boolean = () => false): Promise<Nachpruefung | null> {
  let ausfall = false
  const mitAusfall = async (rechnet: Promise<Ergebnis | null>) => {
    const e = await rechnet
    if (e === null) ausfall = true
    return e
  }
  const drohungen = await pruefeDrohungen(a, ich, vorgabe, (halbzug, uci) => mitAusfall(rechner.zug(halbzug, uci)), () => ausfall || abbruch())
  const gegner: Record<number, string[]> = {}
  for (const { halbzug, ...f } of ausfall ? [] : funde(a.zuege, drohungen, zuege, ich, vorgabe)) {
    if (ausfall || abbruch()) break
    const still = amZugWaere(a.zuege[halbzug].fen, andere(ich))
    const v = still && (await mitAusfall(rechner.stellung(still.fen())))?.varianten[0]
    if (v) gegner[halbzug] = eiltEs(gewinnVon(v), f.zuege[0].gewinn) ? v.pv.slice(0, 3) : []
  }
  return ausfall || abbruch() ? null : { drohungen, gegner }
}

type Gefunden = Pick<EigenerAufbau, 'fund' | 'paar' | 'zuege' | 'klar'>

/** Der zweitbeste Zug ist deutlich schlechter oder verfolgt denselben Plan. */
function eindeutig(z: ZugAnalyse, vorhaben: Vorhaben): boolean {
  return !z.zweiter || z.gewinnVorher - z.zweiter.gewinn >= LOHNT.verpasst || vorhabenVon(spieleNach(z.fen, [z.zweiter.uci])[0]) === vorhaben
}

/** Die geprüften Drohungen, die nicht Stockfishs erste Wahl waren, aber fast gleich gut. */
function ausDrohungen(z: ZugAnalyse, spaeter: ZugAnalyse | undefined, drohungen: Drohung[]): Gefunden | null {
  if (drohungen.length === 0) return null
  const andere: Zugwert[] = z.bestzug && z.bestzug !== z.uci ? [{ uci: z.bestzug, gewinn: z.gewinnVorher, folge: z.besteFolge.slice(1, 6) }] : []
  const zuege = [...andere, ...drohungen.map((d) => d.wert)].sort((x, y) => y.gewinn - x.gewinn)
  const l = loesungen(z.fen, zuege)[0]
  if (!l) return null
  return {
    fund: spaeter?.uci === l.wert.uci && z.verlust >= LOHNT.verpasst ? 'reihenfolge' : 'drohung',
    paar: l.plan.paar, klar: false, zuege: [...zuege, { uci: z.uci, gewinn: z.gewinnNachher, folge: z.folge.slice(0, 5) }],
  }
}

function fundeZu(z: ZugAnalyse, spaeter: ZugAnalyse | undefined): Gefunden | null {
  // Im Schach geht es zuerst um den eigenen König.
  if (!z.bestzug || z.bestzug === z.uci || z.gewinnVorher < 35 || new Chess(z.fen).isCheck()) return null
  const [bester, gespielt] = [spieleNach(z.fen, [z.bestzug])[0], spieleNach(z.fen, [z.uci])[0]]
  const meiner: Zugwert = { uci: z.uci, gewinn: z.gewinnNachher, folge: z.folge.slice(0, 5) }
  const nachher = (danach?: Zugwert[]): Zugwert => ({ uci: z.bestzug!, gewinn: z.gewinnVorher, folge: z.besteFolge.slice(1, danach ? 2 : 6), ...(danach && { danach }) })
  // Ein Schach oder eine Mattdrohung, die viel kostet, während der beste Zug etwas anderes tut.
  // Hast du nur etwas zum Schlagen übersehen, lag es nicht am Zeitpunkt.
  const greiftAn = !gespielt.captured && 'qrbn'.includes(gespielt.piece) && (gespielt.san.endsWith('+') || drohtNach(z.fen, z.uci))
  if (z.verlust >= LOHNT.verfrueht && greiftAn && !bester.captured && vorhabenVon(bester) === 'anders' && mittelspiel(z.fen)) return { fund: 'verfrueht', paar: null, zuege: [nachher(), meiner], klar: eindeutig(z, 'anders') }
  if (z.verlust < LOHNT.verpasst || !ruhig(bester)) return null
  const zuSpaet = spaeter?.uci === z.bestzug
  if (drohtNach(z.fen, z.bestzug)) {
    const zuege = [nachher(), meiner]
    return { fund: zuSpaet ? 'reihenfolge' : 'drohung', paar: loesungen(z.fen, zuege)[0]?.plan.paar ?? null, zuege, klar: eindeutig(z, 'heranholen') }
  }
  // Der beste Zug bereitet die Drohung erst vor: Danach droht sein nächster Zug Matt.
  const [antwort, naechster] = [z.besteFolge[1], z.besteFolge[2]]
  if (!antwort || !naechster) return null
  const danach = spieleNach(bester.after, [antwort])[0].after
  if (!drohtNach(danach, naechster) || drohtNach(z.fen, naechster)) return null
  const zuege = [nachher([{ uci: naechster, gewinn: z.gewinnVorher, folge: z.besteFolge.slice(3, 7) }]), meiner]
  const l = loesungen(z.fen, zuege)[0]
  return l ? { fund: zuSpaet ? 'reihenfolge' : 'helfer', paar: l.plan.paar, zuege, klar: eindeutig(z, 'heranholen') } : null
}

function funde(analyse: ZugAnalyse[], drohungen: Drohung[], zuege: Move[], ich: Color, vorgabe: number): (Gefunden & { halbzug: number })[] {
  return analyse.flatMap((z, i) => {
    if (z.farbe !== ich || i < Math.max(1, vorgabe) || !zuege[i - 1]) return []
    const f = fundeZu(z, analyse[i + 2]) ?? ausDrohungen(z, analyse[i + 2], drohungen.filter((d) => d.halbzug === i))
    return f ? [{ ...f, halbzug: i }] : []
  })
}

/** Wer Züge zurücknimmt und anders weiterspielt, hat zum selben Halbzug eine andere Stellung. Sie gehört deshalb zur Kennung. */
const kennung = (partie: string, halbzug: number, vor: Move) =>
  `e${partie}-${halbzug}-${[...vor.before, ...uciVon(vor)].reduce((n, z) => (n * 31 + z.charCodeAt(0)) >>> 0, 7).toString(36)}`

/**
 * Alle Stellungen einer Partie, in denen `ich` einen Angriff hätte aufbauen können oder zu früh angegriffen hat. Dabei
 * ist nur, was ganz geprüft ist. Sonst könnte der Coach nicht sagen, ob der Gegner selbst etwas drohte.
 */
export function sucheAufbauten(a: Pick<PartieAnalyse, 'zuege' | 'nachpruefung'>, zuege: Move[], ich: Color, partie: string, vorgabe = 0, jetzt = new Date()): EigenerAufbau[] {
  const { drohungen, gegner } = a.nachpruefung ?? { drohungen: [], gegner: {} }
  return funde(a.zuege, drohungen, zuege, ich, vorgabe).flatMap((f) => {
    const [vor, droht] = [zuege[f.halbzug - 1], gegner[f.halbzug]]
    return droht ? [{ ...f, id: kennung(partie, f.halbzug, vor), start: vor.before, davor: uciVon(vor), droht, partie, zeit: jetzt.toISOString() }] : []
  })
}

/** Nimmt neue Stellungen dazu. Dieselbe Stellung zählt nur einmal, die ältesten fallen heraus. */
export function nimmDazu(alt: EigenerAufbau[], neu: EigenerAufbau[]): EigenerAufbau[] {
  const da = new Set(alt.map((e) => e.id))
  const dazu = neu.filter((e) => !da.has(e.id))
  return dazu.length === 0 ? alt : [...alt, ...dazu].slice(-HOECHSTENS)
}

/** Als Aufgabe für das Training. Ihre Schwierigkeit ist nicht gemessen, sie kommen deshalb erst nach den Grundlagen. */
export function alsAufgabe(e: EigenerAufbau): Aufbauaufgabe {
  const art = e.fund === 'verfrueht' ? 'anders' : e.zuege[0].danach ? 'reihe' : 'zug'
  return { id: e.id, art, paar: e.paar, schwere: 5, klar: e.klar, start: e.start, vorher: [e.davor], droht: e.droht, zuege: e.zuege }
}

/** Die Stellung, um die es geht. */
export const fenZu = (e: EigenerAufbau) => spieleNach(e.start, [e.davor])[0].after

/** Adresse der Nachbesprechung mit allen fünf Fragen. */
export function rueckschau(e: EigenerAufbau): string {
  const art = { anders: 'lohnt', sofort: 'lohnt', reihe: 'reihenfolge', zug: 'figur' }[alsAufgabe(e).art]
  return `/aufgaben/aufbau/${e.id}/${art}/a`
}

/** Was in der Partie gefehlt hat, in einem kurzen Satz. */
export function fundText(e: EigenerAufbau): string {
  const fen = fenZu(e)
  const l = loesungen(fen, e.zuege)[0]
  if (!l) return `Dein Angriff mit ${zugInWorten(spieleNach(fen, [e.zuege.at(-1)!.uci])[0])} kam zu früh.`
  if (e.fund === 'reihenfolge') return `${zugInWorten(l.zug)} kam einen Zug zu spät.`
  if (e.fund === 'drohung') return `${zugInWorten(l.zug)} hätte Matt auf ${l.plan.mattfeld} gedroht.`
  return `${gross(DEIN[l.zug.piece])} hätte rechtzeitig nach ${l.zug.to} gekonnt.`
}
