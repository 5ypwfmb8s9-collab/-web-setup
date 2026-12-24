// Bewertung eines Zuges nach der Logik von chess.com. Entscheidend ist, wie viel Gewinnchance ein
// Zug kostet, nicht wie viele Bauernwerte. Dazu kommen die besonderen Fälle: korrekte Opfer,
// einzige gute Züge, Theorie, erzwungene Züge und verpasste Chancen.
import { Chess, type Color, type Move, type Square } from 'chess.js'
import { gewinnVon } from '../engine/gewinn'
import type { Ergebnis } from '../engine/EngineClient'
import { findeUci } from '../game/notation'
import { WERT, beute, tauschgewinn } from './material'

export type Bewertung =
  | 'brillant' | 'stark' | 'bester' | 'ausgezeichnet' | 'gut' | 'theorie'
  | 'ungenau' | 'fehler' | 'verpasst' | 'patzer' | 'erzwungen'

/** In dieser Reihenfolge stehen die Bewertungen in Übersichten. */
export const BEWERTUNGEN: Bewertung[] = [
  'brillant', 'stark', 'bester', 'ausgezeichnet', 'gut', 'theorie', 'ungenau', 'fehler', 'verpasst', 'patzer', 'erzwungen',
]

export const SCHLECHT: Bewertung[] = ['ungenau', 'fehler', 'verpasst', 'patzer']

/** Verlust an Gewinnchance in Prozentpunkten, aufgeteilt wie bei chess.com. */
export function stufeNachVerlust(verlust: number): Bewertung {
  if (verlust <= 2) return 'ausgezeichnet'
  if (verlust <= 5) return 'gut'
  if (verlust <= 10) return 'ungenau'
  if (verlust <= 20) return 'fehler'
  return 'patzer'
}

export interface Zugurteil {
  bewertung: Bewertung
  /** Gewinnchance der ziehenden Seite vor dem Zug (bei bestem Spiel) und danach, in Prozent. */
  gewinnVorher: number
  gewinnNachher: number
  verlust: number
  /** Bester Zug und seine Fortsetzung laut Stockfish. */
  bestzug: string | null
  besteFolge: string[]
  /** Fortsetzung nach dem gespielten Zug, beginnend mit der Antwort des Gegners. */
  folge: string[]
  /** Matt in n Zügen für die ziehende Seite: vorher möglich, nachher noch möglich (negativ: Gegner setzt matt). */
  mattVorher: number | null
  mattNachher: number | null
  /** Der stärkste andere Zug und seine Gewinnchance. */
  zweiter?: { uci: string; gewinn: number } | null
  /** Name der Eröffnung, wenn der Zug zur Theorie gehört. */
  theorie?: string | null
  /** Bei einer verpassten Chance: Der Zug des Gegners davor war nachweislich ein Fehler. */
  geschenk?: true
}

/** Kann `farbe` nach dem Schlag des Gegners sofort anderswo mindestens gleich viel gewinnen? */
function sofortAusgeglichen(nachher: Chess, feld: Square, farbe: Color, wert: number): boolean {
  const billigster = nachher.moves({ verbose: true }).filter((m) => m.to === feld).sort((a, b) => WERT[a.piece] - WERT[b.piece])[0]
  return billigster !== undefined && beute(new Chess(billigster.after), farbe).some((b) => b.gewinn >= wert)
}

/**
 * Bietet der Zug freiwillig eine Figur an, ohne dass der Gegenwert auf der Hand liegt? Wer nur
 * eine größere Figur zurückdroht oder ohnehin Verlorenes laufen lässt, opfert nicht.
 */
export function istOpfer(vorher: Chess, zug: Move): boolean {
  const nachher = new Chess(zug.after)
  if (nachher.isGameOver()) return false
  const gegner = nachher.turn()
  const erbeutet = zug.captured ? WERT[zug.captured] : 0
  const verloren = (spiel: Chess) => Math.max(0, ...beute(spiel, gegner).map((b) => b.gewinn))
  // Eine Figur für zwei Bauern ist ein Opfer, ein Turm für eine geschlagene Figur und einen Bauern noch nicht.
  const einsatz = erbeutet <= 1 ? 1 : 2
  const angebot = beute(nachher, gegner).find((b) => b.figur !== 'p' && b.gewinn - erbeutet >= einsatz)
  if (!angebot || sofortAusgeglichen(nachher, angebot.feld, zug.color, angebot.gewinn)) return false
  if (verloren(vorher) < angebot.gewinn) return true
  // Hing vorher schon etwas, ist es nur dann ein Opfer, wenn man es auch hätte retten können.
  return vorher.moves({ verbose: true }).some((m) => verloren(new Chess(m.after)) < angebot.gewinn)
}

export interface Eingabe {
  fenVorher: string
  uci: string
  /** Analyse vor dem Zug (Sicht der ziehenden Seite). */
  vorher: Ergebnis
  /** Analyse nach dem Zug (Sicht des Gegners). null, wenn die Partie zu Ende ist. */
  nachher: Ergebnis | null
  /** Zug davor, um Zurückschlagen zu erkennen. */
  vorzug?: { to: string; captured?: string } | null
  /** Name der Eröffnung, wenn die Stellung vor und nach dem Zug im Eröffnungsbuch steht. */
  theorie?: string | null
  /**
   * Gewinnchance der ziehenden Seite, bevor der Gegner zuletzt gezogen hat. Daran erkennt man,
   * ob der Gegner die Chance gerade erst zugelassen hat.
   */
  gewinnDavor?: number
}

/** So viel Gewinnchance muss der Zug besser sein als jeder andere, damit er als einziger guter Zug gilt. */
const ABSTAND = 15
/**
 * Bis zu diesem Verlust zählt ein Buchzug als Theorie. Nachgemessen mit Stockfish: Das Königsgambit
 * kostet etwa 6,5 Punkte, Unfug wie 1. g4 oder 1. e4 e5 2. Ke2 mehr als 9. Auch der hat einen Namen
 * im Buch, bekommt aber seine echte Bewertung.
 */
const THEORIE_VERLUST = 8
/** So viele Züge sind im Schach „kaum eine echte Wahl“. */
const WENIG_ZUEGE = 4

/** Wurde eine große Chance ausgelassen, ohne dass die Stellung schlechter wurde als vorher? */
function istVerpasst(o: { verlust: number; gewinnVorher: number; gewinnNachher: number; gewinnDavor?: number; mattVorher: number | null; mattNachher: number | null }): boolean {
  const { verlust, gewinnVorher, gewinnNachher, gewinnDavor, mattVorher, mattNachher } = o
  const kurzesMatt = mattVorher !== null && mattVorher > 0 && mattVorher <= 3 && !(mattNachher !== null && mattNachher > 0)
  if (kurzesMatt) return gewinnNachher >= 45
  if (stufeNachVerlust(verlust) !== 'fehler' && stufeNachVerlust(verlust) !== 'patzer') return false
  if (gewinnDavor === undefined) return gewinnVorher >= 70 && gewinnNachher >= 45
  const geschenk = gewinnVorher - gewinnDavor
  return geschenk >= 10 && gewinnNachher >= gewinnDavor - 5 && (gewinnVorher >= 70 || geschenk >= 20)
}

/** Ab dieser Suchtiefe kann ein Urteil feststehen. */
const FEST_TIEFE = 13
const FEST_ANZAHL = 3

/**
 * Prüft bei jedem Zwischenstand einer Suche nach dem Zug, ob das Urteil schon feststeht: Kommt über drei Tiefen
 * dasselbe heraus, ändert auch mehr Zeit kaum noch etwas daran. Nachgemessen an rund 200 Zügen mit beiden Netzen:
 * Es trifft so genauso oft wie nach 0,55 s, steht aber meist schon nach 0,1 bis 0,2 s.
 */
export function sobaldFest(bilde: (stand: Ergebnis) => Zugurteil | null): (stand: Ergebnis) => boolean {
  const verlauf: (Bewertung | undefined)[] = []
  return (stand) => {
    if (stand.tiefe <= FEST_TIEFE - FEST_ANZAHL) return false
    verlauf.push(bilde(stand)?.bewertung)
    const letzte = verlauf.slice(-FEST_ANZAHL)
    return stand.tiefe >= FEST_TIEFE && letzte.length === FEST_ANZAHL && letzte[0] !== undefined && letzte.every((b) => b === letzte[0])
  }
}

/** Bewertet einen Zug. null, wenn Stockfish keine verlässlichen Zahlen geliefert hat. */
export function beurteile({ fenVorher, uci, vorher, nachher, vorzug, theorie, gewinnDavor }: Eingabe): Zugurteil | null {
  const spiel = new Chess(fenVorher)
  const zug = findeUci(spiel, uci)
  if (!zug) throw new Error(`Der Zug ${uci} passt nicht zur Stellung.`)
  const danach = new Chess(zug.after)
  const beste = vorher.varianten[0]
  const gleicheSuche = vorher.varianten.find((v) => v.pv[0] === uci)
  const antwort = nachher?.varianten[0]
  const zuEnde = danach.isGameOver()
  if (!beste || (!zuEnde && !gleicheSuche && !antwort && nachher !== null)) return null
  const bestzug = beste.pv[0] ?? vorher.bestzug

  const gewinnVorher = gewinnVon(beste)
  let gewinnNachher: number
  let mattNachher: number | null = null
  if (danach.isCheckmate()) gewinnNachher = 100
  // Ohne Analyse danach ist die Partie zu Ende, auch durch Wiederholung oder die 50-Züge-Regel.
  else if (zuEnde || (nachher === null && !gleicheSuche)) gewinnNachher = 50
  else if (gleicheSuche) {
    // Beide Werte aus derselben Suche sind besser vergleichbar als zwei verschieden tiefe Suchen.
    gewinnNachher = gewinnVon(gleicheSuche)
    mattNachher = gleicheSuche.matt ?? null
  } else {
    gewinnNachher = 100 - gewinnVon(antwort!)
    mattNachher = antwort!.matt !== undefined ? -antwort!.matt : null
  }

  const warBester = uci === bestzug || danach.isCheckmate()
  const verlust = warBester ? 0 : Math.max(0, gewinnVorher - gewinnNachher)
  const zweite = vorher.varianten.find((v) => v.pv[0] !== uci)
  const zweiter = zweite?.pv[0] ? { uci: zweite.pv[0], gewinn: gewinnVon(zweite) } : null
  const legale = spiel.moves().length
  const mattVorher = beste.matt ?? null
  const einzigGut = warBester && zweiter !== null && gewinnNachher - zweiter.gewinn >= ABSTAND

  let bewertung: Bewertung = warBester ? 'bester' : stufeNachVerlust(verlust)
  if (legale === 1) bewertung = 'erzwungen'
  else if (danach.isCheckmate()) bewertung = 'bester'
  else if (theorie && verlust <= THEORIE_VERLUST) bewertung = 'theorie'
  else if (spiel.isCheck() && legale <= WENIG_ZUEGE && einzigGut) bewertung = 'erzwungen'
  else if (verlust <= 2 && gewinnNachher >= 50 && (zweiter === null || zweiter.gewinn < 90) && istOpfer(spiel, zug)) bewertung = 'brillant'
  else if (
    einzigGut && legale > 3 && gewinnNachher >= 35 &&
    !(vorzug?.captured && vorzug.to === zug.to) &&
    // Eine angegriffene Figur wegzuziehen ist naheliegend, nicht großartig.
    !beute(spiel, danach.turn()).some((b) => b.feld === zug.from) &&
    // Eine ungedeckte Figur einzusammeln ist richtig, aber keine besondere Leistung.
    !(zug.captured && WERT[zug.captured] >= 3 && tauschgewinn(new Chess(zug.after), zug.to) === 0)
  ) bewertung = 'stark'
  else if (istVerpasst({ verlust, gewinnVorher, gewinnNachher, gewinnDavor, mattVorher, mattNachher })) bewertung = 'verpasst'

  return {
    bewertung,
    gewinnVorher,
    gewinnNachher: warBester && !zuEnde ? gewinnVorher : gewinnNachher,
    verlust,
    bestzug,
    besteFolge: beste.pv,
    folge: gleicheSuche && (!antwort || antwort.pv.length === 0) ? gleicheSuche.pv.slice(1) : (antwort?.pv ?? []),
    mattVorher,
    mattNachher: danach.isCheckmate() ? 0 : mattNachher,
    zweiter,
    ...(theorie && verlust <= THEORIE_VERLUST ? { theorie } : {}),
    ...(bewertung === 'verpasst' && gewinnDavor !== undefined && gewinnVorher - gewinnDavor > 10 ? { geschenk: true as const } : {}),
  }
}
