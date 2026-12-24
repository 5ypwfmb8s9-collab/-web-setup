// Wann steht ein Vorschlag, und wann darf Stockfish aufhören? Mehr Zeit macht das Handy warm, die Züge aber kaum besser:
// Stockfish wechselt dann vor allem zwischen Zügen, die gleich gut sind. Nachgemessen an 58 Stellungen gegen eine lange
// Suche mit dem großen Netz: Nach bis zu 10 Sekunden kosteten die Vorschläge im Mittel 0,3 Prozentpunkte Gewinnchance,
// nach diesen Regeln 0,2, bei einem Achtel der Rechenzeit. Vorher wechselte der gezeigte Zug in fast jeder zweiten
// Stellung, jetzt in keiner davon.
import type { Ergebnis } from '../engine/EngineClient'
import { gewinnVon } from '../engine/gewinn'
import type { Analysezeile } from '../engine/uci'
import { taugtAlsIdee } from './ideen'

export interface Rechengrenzen {
  /** Ab dieser Tiefe erscheint der Vorschlag, sobald der beste Zug feststeht. */
  zeigeTiefe: number
  /** Länger wartet niemand: Dann erscheint der beste Zug, den Stockfish bis dahin kennt. */
  zeigeMs: number
  /** Ab dieser Tiefe endet die Suche, sobald der beste Zug feststeht. */
  tiefe: number
  /** Länger rechnet Stockfish nie an einer Stellung. */
  ms: number
}

/** Flachere Suchen sind für Vorschläge und Urteile zu ungenau. */
const MINDEST_TIEFE = 12
/** Trennen zwei Züge weniger Prozentpunkte Gewinnchance, sind sie gleich gut. */
const GLEICH_GUT = 2
/** Verliert eine gezeigte Idee bis zum Ende der Suche so viele Prozentpunkte, stimmt der Vorschlag nicht mehr. */
const TRUEGT_AB = 4
/** Ist ein Zug klar der beste, steht er schon ab dieser Tiefe fest. */
const KLAR_TIEFE = 13
/** Über so viele Tiefen muss der beste Zug gleich gut bleiben, bis er erscheint und bis die Suche endet. */
const ZEIGE_NACH = 3
const ENDE_NACH = 4

export const istBrauchbar = (stand: Ergebnis | null): boolean => (stand?.tiefe ?? 0) >= MINDEST_TIEFE

const besterZug = (stand: Ergebnis): string | undefined => stand.varianten[0]?.pv[0]

/** Ist dieser Zug nach dem neuesten Stand der beste oder genauso gut? */
export function istGleichGut({ varianten }: Ergebnis, uci: string | undefined): boolean {
  const [beste] = varianten
  const zug = varianten.find((v) => v.pv[0] === uci)
  if (!beste || !zug) return false
  // Matt vergleicht sich nur mit Matt: Das eigene muss ebenso schnell kommen, das des Gegners ebenso spät.
  if (beste.matt !== undefined || zug.matt !== undefined) {
    return beste.matt !== undefined && zug.matt !== undefined && beste.matt > 0 === zug.matt > 0 && zug.matt <= beste.matt
  }
  return gewinnVon(beste) - gewinnVon(zug) < GLEICH_GUT
}

/** Stellt diesen Zug an die erste Stelle, wenn er so gut ist wie der beste. */
function bevorzuge(stand: Ergebnis, uci: string | undefined): Ergebnis {
  if (uci === undefined || uci === besterZug(stand) || !istGleichGut(stand, uci)) return stand
  const ist = (v: Analysezeile) => v.pv[0] === uci
  return { ...stand, bestzug: uci, varianten: [...stand.varianten.filter(ist), ...stand.varianten.filter((v) => !ist(v))] }
}

/** Klar ist der beste Zug, wenn es daneben keine zweite Idee gibt, zum Beispiel weil nur einer erlaubt ist. */
const istKlar = ({ varianten: [beste, zweite] }: Ergebnis): boolean => !zweite || !taugtAlsIdee(zweite, beste)

/** Ist am Ende der Suche etwas falsch, das noch zu sehen ist, obwohl der beste Zug derselbe bleibt? */
function istUeberholt({ varianten: gezeigt }: Ergebnis, { varianten: ende }: Ergebnis): boolean {
  if ((ende[0].matt ?? 0) > 0 && !((gezeigt[0].matt ?? 0) > 0)) return true
  // Ein Zug, der nicht mehr zu den besten gehört, ist höchstens so gut wie der letzte davon.
  const verlust = (liste: Analysezeile[], uci: string) => gewinnVon(liste[0]) - gewinnVon(liste.find((v) => v.pv[0] === uci) ?? liste[liste.length - 1])
  return gezeigt.some((v) => taugtAlsIdee(v, gezeigt[0]) && verlust(ende, v.pv[0]) - verlust(gezeigt, v.pv[0]) >= TRUEGT_AB)
}

/** Begleitet eine Suche nach den besten Zügen. */
export class Vorschlagswahl {
  /** Dieser Vorschlag ist zu sehen. Während der Suche ändert er sich nicht, damit niemand umlernen muss. */
  gezeigt: Ergebnis | null
  private grenzen: Rechengrenzen
  /** Diesen Zug hat der letzte Plan für jetzt angekündigt. Er gilt weiter, solange kein anderer besser ist. */
  private angekuendigt: string | undefined
  private neuester: Ergebnis | null = null
  /** Der beste Zug jeder Tiefe, die neueste zuletzt. */
  private verlauf: (string | undefined)[] = []
  private eilig = false

  /** `gezeigt`: Dieser Vorschlag ist schon zu sehen, zum Beispiel weil die Suche unterbrochen war. */
  constructor(grenzen: Rechengrenzen, { gezeigt = null, angekuendigt }: { gezeigt?: Ergebnis | null; angekuendigt?: string } = {}) {
    this.grenzen = grenzen
    this.gezeigt = gezeigt
    this.angekuendigt = angekuendigt
  }

  /** Nimmt den nächsten Zwischenstand auf. true, wenn damit der Vorschlag erscheint. */
  nimm(stand: Ergebnis): boolean {
    if (stand.varianten.length === 0) return false
    this.neuester = stand
    this.verlauf.push(besterZug(stand))
    return this.zeige()
  }

  /** Die Wartezeit ist um. true, wenn damit der Vorschlag erscheint. */
  draenge(): boolean {
    this.eilig = true
    return this.zeige()
  }

  /** Mehr Rechenzeit würde an diesem Vorschlag nichts mehr ändern. */
  get fertig(): boolean {
    return this.steht(this.grenzen.tiefe, ENDE_NACH)
  }

  /** Danach wird der nächste Zug beurteilt: die neuesten Zahlen, aber der beste Zug ist der, der gerade zu sehen ist. */
  get stand(): Ergebnis | null {
    const { gezeigt, neuester } = this
    if (!gezeigt) return neuester
    // Nach einer Unterbrechung fängt die neue Suche wieder flach an.
    if (!neuester || neuester.tiefe < gezeigt.tiefe) return gezeigt
    const stand = bevorzuge(neuester, besterZug(gezeigt))
    return besterZug(stand) === besterZug(gezeigt) ? stand : gezeigt
  }

  /**
   * Nimmt das Ergebnis der ganzen Suche auf und gibt zurück, wonach ab jetzt beurteilt wird. Zu sehen ist danach nur
   * dann etwas anderes, wenn ein anderer Zug klar besser ist, ein Matt gefunden wurde oder eine gezeigte Idee trügt.
   */
  schliesse(ergebnis: Ergebnis): Ergebnis {
    const { gezeigt } = this
    // Kam die fortgesetzte Suche nicht so weit wie die unterbrochene, weiß sie es nicht besser.
    if (gezeigt && ergebnis.tiefe < gezeigt.tiefe) return gezeigt
    const bleibt = gezeigt !== null && istGleichGut(ergebnis, besterZug(gezeigt))
    const ende = bevorzuge(ergebnis, bleibt ? besterZug(gezeigt) : this.angekuendigt)
    if (!bleibt || istUeberholt(gezeigt, ende)) this.gezeigt = ende
    return ende
  }

  private zeige(): boolean {
    if (this.gezeigt || !this.neuester || !istBrauchbar(this.neuester) || !(this.eilig || this.steht(this.grenzen.zeigeTiefe, ZEIGE_NACH))) return false
    this.gezeigt = bevorzuge(this.neuester, this.angekuendigt)
    return true
  }

  /** War der beste Zug der letzten Tiefen immer derselbe oder ein gleich guter? */
  private steht(abTiefe: number, anzahl: number): boolean {
    const { neuester } = this
    if (!neuester || this.verlauf.length < anzahl) return false
    if (neuester.tiefe < abTiefe && !(neuester.tiefe >= KLAR_TIEFE && istKlar(neuester))) return false
    return this.verlauf.slice(-anzahl).every((zug) => istGleichGut(neuester, zug))
  }
}
