// Steuerung einer Partie gegen Stockfish, unabhängig von der Oberfläche.
// Der Gegner und die Analyse laufen in getrennten Engines. Jede Antwort wird nur verwendet,
// wenn die Zugfolge noch dieselbe ist: Nach Zurücknehmen oder Neustart sind alte Ergebnisse wertlos.
import { Chess, type Move, type Square } from 'chess.js'
import type { Ergebnis, SuchAuftrag, Suche } from '../engine/EngineClient'
import { stufeZu, type Spielstaerke } from '../engine/stufen'
import type { Analysezeile } from '../engine/uci'
import { stellungFuerDrohung } from '../coach/bester'
import { beurteile, sobaldFest, type Zugurteil } from '../coach/einstufung'
import { FOLGE_LAENGE } from '../coach/folge'
import { gewinnVon } from '../engine/gewinn'
import { spieleUci, uciVon } from '../game/notation'
import { spielende, zugAusfuehren, type Umwandlung } from '../game/rules'
import { taugtAlsIdee } from './ideen'
import { Vorschlagswahl, istBrauchbar, type Rechengrenzen } from './vorschlag'

export type Farbe = 'w' | 'b'

export interface PartieEnde {
  ergebnis: 'sieg' | 'niederlage' | 'remis'
  text: string
}

export interface PartieZustand {
  id: string
  beginn: string
  /** Farbe des Spielers. */
  farbe: Farbe
  stufe: number
  lernmodus: boolean
  /** Züge der Eröffnung, nach der die Partie begonnen hat. Der Neustart kehrt dorthin zurück. */
  start: string[]
  /** So viele Halbzüge davon stehen noch am Anfang der Partie. Sie zählen nicht als eigene Züge. */
  vorgabe: number
  zuege: Move[]
  /** Urteil je Halbzug, null solange noch gerechnet wird. */
  urteile: (Zugurteil | null)[]
  /** Eigene Halbzüge mit Hilfe: Der Coach hatte schon Züge gezeigt, oder es war der zweite Versuch in derselben Stellung. */
  hilfen: number[]
  /** Zurückgenommene eigene Züge. Auch sie sagen etwas über die Spielstärke. */
  verworfen: Wertung[]
  /**
   * Stellungen (als Zugfolge), die man durch Zurücknehmen verlassen hat und in denen der erste Zug schon gezählt hat,
   * zur Eröffnung gehörte oder vom Coach verraten war. Wer dort wieder zieht, zieht zum zweiten Mal.
   */
  verbraucht: string[]
  ende: PartieEnde | null
  gegnerDenkt: boolean
  /** Der Vorschlag zur aktuellen Stellung (Spieler am Zug). Er erscheint, sobald er feststeht, und bleibt dann stehen. */
  analyse: Ergebnis | null
  /** Rechnet Stockfish noch an dieser Stellung? Erst danach ist der Vorschlag endgültig. */
  rechnet: boolean
  /** Was der Gegner spielen würde, wenn er noch einmal am Zug wäre, aus seiner Sicht bewertet. */
  drohung: Analysezeile | null
  stoerung: boolean
}

/** So liegt eine laufende Partie im Speicher. */
export interface PartieSicherung {
  id: string
  beginn: string
  farbe: Farbe
  stufe: number
  lernmodus: boolean
  start?: string[]
  vorgabe?: number
  uci: string[]
  urteile: (Zugurteil | null)[]
  hilfen?: number[]
  verworfen?: Wertung[]
  verbraucht?: string[]
  aufgegeben?: boolean
}

export interface Dienste {
  analyse: (auftrag: SuchAuftrag) => Suche
  gegnerZug: (zuege: string[], stufe: Spielstaerke) => Promise<string | null>
  /** Wann ein Vorschlag erscheint und wie lange Stockfish höchstens daran rechnet. */
  grenzen: () => Rechengrenzen
  warte: (ms: number) => Promise<void>
  /** Name der Eröffnung, wenn beide Stellungen im Eröffnungsbuch stehen. */
  theorie: (fenVorher: string, fenNachher: string) => string | null
  sichere: (p: PartieSicherung | null) => void
  /** Die Partie ist zu Ende. Kommt noch ein Urteil über die letzten Züge nach, folgt ein weiterer Aufruf. */
  beendet: (p: PartieZustand) => void
  /** Ein eigener Zug ist beurteilt. */
  beurteilt: (zug: Move, davor: Move | null, urteil: Zugurteil, partie: string) => void
}

interface OffeneSuche {
  suche: Suche
  /** Zugfolge der Stellung, an der gerechnet wird. */
  schluessel: string
  /** Was aus ihr schon bekannt ist. */
  stand: () => Ergebnis | null
}

const VARIANTEN = 3
/** So lange läuft die Suche höchstens weiter, falls der Spieler sofort zieht. Langsame Handys brauchen für ein brauchbares Ergebnis länger. */
const MINDEST_MS = 2400
const PRUEF_MS = 60
const URTEIL_TIEFE = 15
/**
 * Kurze Suche nur für das Urteil über den letzten Zug. Mit einer einzigen Variante erreicht Stockfish dieselbe Tiefe
 * rund viermal so schnell wie mit dreien. Nachgemessen trifft das Urteil damit genauso oft wie nach 0,55 s mit dreien.
 */
const URTEIL_MS = 350
/** Suche nach dem eigenen Zug, während der Gegner überlegt. */
const NACHHER_MS = 900
/** Kurze Suche nach der Absicht des Gegners, bevor die eigentliche Analyse beginnt. */
const DROH_MS = 300
const DROH_TIEFE = 14
/**
 * In etwa jeder fünften Stellung nennt Stockfish von einer Idee weniger Züge, als die App zeigt. Eine Suche vom Ende
 * dieser Züge aus ergänzt den Rest. Nachgemessen an 53 zu kurzen Folgen reicht diese Tiefe immer, meist in 11 ms.
 */
const FOLGE_MS = 150
export const FOLGE_TIEFE = 12
/** Der Gegner antwortet nie schneller, damit der eigene Zug in Ruhe ankommt. */
const GEGNER_PAUSE_MS = 550
/** So lange steht das Zeichen am eigenen Zug, bevor der Gegner antwortet. */
const ZEICHEN_MS = 600
/** Länger wartet der Gegner nicht auf das Urteil, zum Beispiel wenn die Analyse ausgefallen ist. */
const URTEIL_FRIST_MS = 3000

const mitHilfeBei = (hilfen: number[], halbzug: number) => (hilfen.includes(halbzug) ? hilfen : [...hilfen, halbzug])

/** Was ein Zug für die Elo-Einschätzung hergibt. */
export type Wertung = Pick<Zugurteil, 'gewinnVorher' | 'verlust'>

/** Die eigenen beurteilten Züge ab einem Halbzug. Was die Eröffnung vorgab, zählt nicht. `allein`: nur Züge ohne Hilfe. */
export function eigeneWertungen(z: PartieZustand, ab: number, allein: boolean): Wertung[] {
  return z.urteile.flatMap((u, i) => {
    if (!u || i < Math.max(ab, z.vorgabe) || z.zuege[i].color !== z.farbe || (allein && z.hilfen.includes(i))) return []
    return [{ gewinnVorher: u.gewinnVorher, verlust: u.verlust }]
  })
}

/** Kennung der ersten Partie, wenn nach dem Ende von einer früheren Stellung aus weitergespielt wurde. */
export const stammVon = (id: string) => id.split('~')[0]

export class PartieSteuerung {
  private d: Dienste
  private z: PartieZustand | null = null
  private hoerer = new Set<() => void>()
  private analysen = new Map<string, Ergebnis>()
  /** Der endgültige Plan zu jeder Stellung. Wer zu ihr zurückkommt, findet ihn unverändert wieder. */
  private plaene = new Map<string, Ergebnis>()
  private drohungen = new Map<string, Analysezeile>()
  /** Kurze Suchen am Rande: was der Gegner vorhat und wie eine Idee weitergeht. */
  private nebenher = new Set<Suche>()
  private urteilSuche: Suche | null = null
  /** Was unter „Dein Plan“ stand, als der Spieler zuletzt gezogen hat. */
  private letzterPlan: Ergebnis | null = null
  /** Alle Suchen, deren Ergebnis noch aussteht, die neueste zuletzt. */
  private offen: OffeneSuche[] = []
  /** Steigt bei jeder Änderung der Zugfolge. Alte Antworten erkennt man an der alten Nummer. */
  private lauf = 0

  constructor(dienste: Dienste) {
    this.d = dienste
  }

  beobachte = (f: () => void): (() => void) => {
    this.hoerer.add(f)
    return () => this.hoerer.delete(f)
  }
  zustand = (): PartieZustand | null => this.z

  get spiel(): Chess {
    return stellungAus(this.z?.zuege ?? [])
  }

  private setze(teil: Partial<PartieZustand>) {
    if (!this.z) return
    this.z = { ...this.z, ...teil }
    for (const f of this.hoerer) f()
  }

  private get uci(): string[] {
    return (this.z?.zuege ?? []).map(uciVon)
  }

  /** Neue Partie von der Grundstellung aus oder nach den Zügen einer Eröffnung (`uci`). */
  neu({ uci = [], ...o }: { farbe: Farbe; stufe: number; lernmodus: boolean; uci?: string[] }, rechnen = true): void {
    this.lade({ id: `partie-${Date.now()}`, beginn: new Date().toISOString(), ...o, start: uci, vorgabe: uci.length, uci, urteile: [] }, rechnen)
  }

  /** Setzt eine gespeicherte Partie fort oder beginnt eine neue. Ohne `rechnen` geht es erst mit setzeFort() weiter. */
  lade(p: PartieSicherung, rechnen = true): void {
    this.verwerfeSuchen()
    this.analysen.clear()
    this.plaene.clear()
    this.drohungen.clear()
    const spiel = new Chess()
    const zuege: Move[] = []
    for (const u of p.uci) {
      const zug = spieleUci(spiel, u)
      if (!zug) break
      zuege.push(zug)
    }
    this.z = {
      id: p.id, beginn: p.beginn, farbe: p.farbe, stufe: p.stufe, lernmodus: p.lernmodus,
      start: p.start ?? [], vorgabe: Math.min(p.vorgabe ?? 0, zuege.length), zuege, urteile: zuege.map((_, i) => p.urteile[i] ?? null),
      hilfen: p.hilfen ?? [], verworfen: p.verworfen ?? [], verbraucht: p.verbraucht ?? [], ende: null, gegnerDenkt: false, analyse: null, drohung: null, rechnet: false, stoerung: false,
    }
    if (rechnen) this.nachAenderung()
    else this.setze({})
  }

  setzeLernmodus(an: boolean): void {
    this.setze({ lernmodus: an })
    this.sichere()
  }

  /** Läuft noch eine Suche, aus der eine Bewertung entstehen kann? */
  get bewertetNoch(): boolean {
    return this.offen.length > 0
  }

  get spielerAmZug(): boolean {
    return Boolean(this.z && !this.z.ende && this.farbeAmZug === this.z.farbe)
  }

  private get farbeAmZug(): Farbe {
    return (this.z?.zuege.length ?? 0) % 2 === 0 ? 'w' : 'b'
  }

  /** Zug des Spielers. Gibt den Zug zurück oder null, wenn er nicht erlaubt ist. */
  ziehe(von: Square, nach: Square, umwandlung?: Umwandlung): Move | null {
    if (!this.z || !this.spielerAmZug) return null
    const zug = zugAusfuehren(this.spiel, von, nach, umwandlung)
    if (!zug) return null
    if (this.z.verbraucht.includes(this.uci.join(' '))) this.z = { ...this.z, hilfen: mitHilfeBei(this.z.hilfen, this.z.zuege.length) }
    this.haengeAn(zug)
    return zug
  }

  /** Der Coach zeigt zu dieser Stellung Züge. Der nächste eigene zählt nicht für die Elo, auch wenn man vorher die App schließt. */
  merkeHilfe(): void {
    if (!this.z || !this.spielerAmZug || this.z.hilfen.includes(this.z.zuege.length)) return
    this.setze({ hilfen: mitHilfeBei(this.z.hilfen, this.z.zuege.length) })
    this.sichere()
  }

  private haengeAn(zug: Move): void {
    if (!this.z) return
    // Die Suche der alten Stellung wird nicht verworfen: Ihr Ergebnis braucht der Coach für das Urteil.
    void this.beendeVorherSuche()
    this.verwerfeNebenher()
    if (zug.color === this.z.farbe) {
      // Zieht der Spieler schon weiter, beurteilt die Suche der alten Stellung den Zug des Gegners gleich mit.
      this.verwerfeUrteilsuche()
      this.letzterPlan = this.z.analyse
    }
    this.z = { ...this.z, zuege: [...this.z.zuege, zug], urteile: [...this.z.urteile, null], analyse: null, drohung: null, rechnet: false }
    this.nachAenderung()
  }

  /** Nimmt den letzten eigenen Zug samt Antwort zurück. */
  zurueck(): void {
    if (!this.z || !this.kannZurueck) return
    const { zuege, farbe } = this.z
    let n = zuege.length - 1
    while (n > 0 && (n % 2 === 0 ? 'w' : 'b') !== farbe) n--
    this.kuerze(n)
  }

  /** Geht zur Stellung nach `n` Halbzügen zurück. Die Partie läuft von dort weiter. */
  weiterAb(n: number): void {
    if (this.z && n >= 0 && n < this.z.zuege.length) this.kuerze(n)
  }

  private kuerze(n: number): void {
    if (!this.z) return
    this.verwerfeSuchen()
    const { urteile, hilfen, farbe, vorgabe, verworfen, verbraucht } = this.z
    // Wer so schnell zurücknimmt, dass es noch kein Urteil gibt, hat noch einen Versuch. So zählt jede Stellung genau einmal.
    const jetzt = this.uci
    const dazu = [...jetzt, ''].flatMap((_, i) => (
      i >= n && (i % 2 === 0 ? 'w' : 'b') === farbe && (i < vorgabe || hilfen.includes(i) || urteile[i]) ? [jetzt.slice(0, i).join(' ')] : []
    ))
    const neu = this.z.ende
      // Eine beendete Partie ist gespeichert und bleibt, wie sie war. Von hier an ist es eine neue mit gleichem Stamm.
      ? { id: `${stammVon(this.z.id)}~${Date.now()}`, beginn: new Date().toISOString(), verworfen: [], verbraucht: [] }
      : { verworfen: [...verworfen, ...eigeneWertungen(this.z, n, true)], verbraucht: [...new Set([...verbraucht, ...dazu])] }
    this.z = { ...this.z, ...neu, hilfen: hilfen.filter((i) => i <= n), vorgabe: Math.min(vorgabe, n), zuege: this.z.zuege.slice(0, n), urteile: urteile.slice(0, n), ende: null, analyse: null, drohung: null, rechnet: false, stoerung: false }
    this.nachAenderung()
  }

  get kannZurueck(): boolean {
    if (!this.z) return false
    // Als Schwarz gehört der erste Zug dem Gegner, der bleibt stehen.
    return this.z.zuege.length > (this.z.farbe === 'w' ? 0 : 1)
  }

  /** Von vorn mit gleicher Stärke und Farbe. Begann die Partie nach einer Eröffnung, beginnt auch die neue dort. */
  neustart(): void {
    if (this.z) this.neu({ farbe: this.z.farbe, stufe: this.z.stufe, lernmodus: this.z.lernmodus, uci: this.z.start })
  }

  aufgeben(): void {
    if (!this.z || this.z.ende) return
    this.lauf++
    // Die letzte Suche wird kurz zu Ende gebracht, sonst bekäme der letzte Zug kein Urteil.
    void this.beendeVorherSuche()
    this.verwerfeNebenher()
    this.schliesse({ ergebnis: 'niederlage', text: 'Du hast aufgegeben.' })
  }

  /** Hält alle Berechnungen an, wenn die Partie nicht mehr zu sehen ist. */
  pausiere(): void {
    // Nach dem Ende läuft höchstens noch die kurze Suche zum letzten Zug. Sie gehört zur Einschätzung der Partie.
    if (this.z?.ende) return
    this.lauf++
    this.verwerfeSuchen()
    // `rechnet` bleibt, wie es ist: Eine unterbrochene Suche geht weiter, sobald die Partie wieder zu sehen ist.
    this.setze({ gegnerDenkt: false })
  }

  /** Rechnet weiter, sobald die Partie wieder zu sehen ist. */
  setzeFort(): void {
    if (!this.z || this.z.ende) return
    this.holeNach()
    this.nachAenderung()
  }

  /** Startet nach einer Störung alles neu, was gerade fehlt. */
  erneut(): void {
    this.setze({ stoerung: false })
    this.holeNach()
    this.nachAenderung()
  }

  /**
   * Wer die App gleich nach dem Zug schließt, hat für die letzten Züge noch keine Bewertung.
   * Kurze Suchen holen sie nach, damit wirklich jeder Zug ein Zeichen bekommt.
   */
  private holeNach(): void {
    if (!this.z) return
    const uci = this.uci
    const n = uci.length
    const fehlt = [n - 1, n - 2, n - 3].filter((i) => i >= 0 && !this.z!.urteile[i])
    const stellungen = [...new Set(fehlt.flatMap((i) => [i, i + 1]))].filter((i) => i < n && !this.analysen.has(uci.slice(0, i).join(' ')))
    for (const i of stellungen.sort((a, b) => a - b)) {
      const zuege = uci.slice(0, i)
      const eintrag: OffeneSuche = { suche: this.d.analyse({ zuege, optionen: { MultiPV: VARIANTEN }, tiefe: URTEIL_TIEFE, bedenkzeitMs: NACHHER_MS }), schluessel: zuege.join(' '), stand: () => null }
      this.offen.push(eintrag)
      void eintrag.suche.ergebnis.then((e) => {
        this.offen = this.offen.filter((o) => o !== eintrag)
        if (!e || e.varianten.length === 0) return this.setze({})
        this.analysen.set(eintrag.schluessel, e)
        this.urteileNach(i)
        this.urteileNach(i + 1)
      })
    }
  }

  private schliesse(ende: PartieEnde): void {
    this.setze({ ende, gegnerDenkt: false, rechnet: false })
    this.d.sichere(null)
    if (this.z) this.d.beendet(this.z)
  }

  private sichere(): void {
    if (!this.z || this.z.ende) return
    const { id, beginn, farbe, stufe, lernmodus, start, vorgabe, urteile, hilfen, verworfen, verbraucht } = this.z
    this.d.sichere({ id, beginn, farbe, stufe, lernmodus, start, vorgabe, uci: this.uci, urteile, hilfen, verworfen, verbraucht })
  }

  private nachAenderung(): void {
    if (!this.z) return
    const lauf = ++this.lauf
    const ende = spielende(this.spiel)
    if (ende.ende) {
      const ergebnis = ende.ergebnis === 'remis' ? 'remis' : this.farbeAmZug === this.z.farbe ? 'niederlage' : 'sieg'
      this.urteileNach(this.z.zuege.length)
      this.schliesse({ ergebnis, text: ende.text })
      return
    }
    const amZug = this.spielerAmZug
    this.setze({ gegnerDenkt: !amZug })
    this.sichere()
    // Das Urteil über den letzten Zug hat Vorrang vor den Vorschlägen. So erscheint sein Zeichen mit dem Zug und nicht erst beim nächsten.
    const urteil = this.urteileUeberLetzten()
    void this.analysiere(lauf)
    if (!amZug) void this.antworte(lauf, urteil)
  }

  /**
   * Gehörte der letzte Zug zu den berechneten Varianten, steht sein Urteil sofort fest. Sonst holt es eine kurze Suche nach.
   * Endet, sobald das Urteil da ist oder feststeht, dass keines kommt.
   */
  private async urteileUeberLetzten(): Promise<void> {
    const zuege = this.uci
    const n = zuege.length
    this.urteileNach(n)
    if (n === 0 || this.z?.urteile[n - 1]) return
    // Die Züge einer Eröffnung bekommen kein Urteil: Die Stellung davor wurde nie berechnet.
    const davor = zuege.slice(0, n - 1).join(' ')
    if (!this.analysen.has(davor) && !this.offen.some((o) => o.schluessel === davor)) return
    // Nach dem Zurücknehmen kann dort schon ein anderer Zug stehen.
    const gilt = () => this.uci.slice(0, n).join(' ') === zuege.join(' ')
    const fest = sobaldFest((stand) => (gilt() ? this.bildeUrteil(n, stand) : null))
    // Kam das Urteil über den Zug davor nicht rechtzeitig, liefert es jetzt die Suche der Stellung danach.
    this.verwerfeUrteilsuche()
    const suche = this.d.analyse({
      zuege,
      optionen: { MultiPV: 1 },
      tiefe: URTEIL_TIEFE,
      bedenkzeitMs: URTEIL_MS,
      beiStand: (stand) => { if (fest(stand)) this.urteileNach(n, stand) },
    })
    this.urteilSuche = suche
    const ergebnis = await suche.ergebnis
    if (this.urteilSuche === suche) this.urteilSuche = null
    if (ergebnis && ergebnis.varianten.length > 0 && gilt()) this.urteileNach(n, ergebnis)
  }

  private async antworte(lauf: number, urteil: Promise<void>): Promise<void> {
    if (!this.z) return
    const stufe = stufeZu(this.z.stufe)
    const zuege = this.uci
    // Erst das Zeichen am eigenen Zug, dann die Antwort. Sonst erscheint es neben dem Zug des Gegners, und schlägt der die Figur gleich, gar nicht.
    const zeichen = urteil.then(() => (this.z?.urteile[zuege.length - 1] ? this.d.warte(ZEICHEN_MS) : undefined))
    const pause = Promise.all([this.d.warte(GEGNER_PAUSE_MS), Promise.race([zeichen, this.d.warte(URTEIL_FRIST_MS)])])
    // Fällt die Engine einmal aus, startet sie neu. Erst beim zweiten Mal ist es eine Störung.
    const uci = (await this.d.gegnerZug(zuege, stufe)) ?? (lauf === this.lauf ? await this.d.gegnerZug(zuege, stufe) : null)
    await pause
    if (lauf !== this.lauf || !this.z) return
    const zug = uci ? spieleUci(this.spiel, uci) : null
    if (!zug) {
      this.setze({ gegnerDenkt: false, stoerung: true })
      return
    }
    this.haengeAn(zug)
  }

  /** Beendet die Suche der vorigen Stellung, gibt ihr aber eine Mindestzeit für ein brauchbares Urteil. */
  private async beendeVorherSuche(): Promise<void> {
    const s = this.offen.at(-1)
    if (!s) return
    // Nachgeholte Suchen zu früheren Stellungen brauchen keine Mindestzeit.
    const wichtig = s.schluessel === this.uci.join(' ')
    for (let t = 0; wichtig && t < MINDEST_MS && !istBrauchbar(s.stand()) && this.offen.includes(s); t += PRUEF_MS) await this.d.warte(PRUEF_MS)
    s.suche.stoppen()
  }

  private async analysiere(lauf: number): Promise<void> {
    if (!this.z) return
    const zuege = this.uci
    const schluessel = zuege.join(' ')
    const amZug = this.spielerAmZug
    const bekannt = this.analysen.get(schluessel)
    if (bekannt) {
      if (amZug) {
        void this.zeigeFertig(lauf, this.plaene.get(schluessel) ?? bekannt)
        void this.sucheDrohung(lauf, schluessel)
      }
      return
    }
    const grenzen = this.d.grenzen()
    const wahl = amZug ? new Vorschlagswahl(grenzen, { gezeigt: this.z.analyse, angekuendigt: this.angekuendigt() }) : null
    const zeige = (erscheint: boolean) => { if (wahl && erscheint && lauf === this.lauf) this.setze({ analyse: wahl.gezeigt }) }
    let letzter: Ergebnis | null = null
    if (amZug) void this.sucheDrohung(lauf, schluessel)
    const auftrag: SuchAuftrag = {
      zuege,
      optionen: { MultiPV: VARIANTEN },
      // Ist der Gegner am Zug, geht es nur um das Urteil über seine Antwort.
      ...(wahl ? { bedenkzeitMs: grenzen.ms } : { tiefe: URTEIL_TIEFE, bedenkzeitMs: NACHHER_MS }),
      beiStand: (stand) => {
        letzter = stand
        if (!wahl) return
        zeige(wahl.nimm(stand))
        // Ab dieser Tiefe reicht es für ein Urteil über den Zug des Gegners.
        if (lauf === this.lauf && stand.tiefe >= URTEIL_TIEFE) this.urteileNach(zuege.length, stand)
        if (wahl.fertig) eintrag.suche.stoppen()
      },
    }
    // Wartet hinter einer noch laufenden Suche, die Reihenfolge regelt die Engine-Schlange.
    const eintrag: OffeneSuche = { suche: undefined as unknown as Suche, schluessel, stand: () => (wahl ? wahl.stand : letzter) }
    eintrag.suche = this.d.analyse(auftrag)
    this.offen.push(eintrag)
    if (wahl) {
      this.setze({ rechnet: true })
      void this.d.warte(grenzen.zeigeMs).then(() => zeige(wahl.draenge()))
    }
    const ergebnis = await eintrag.suche.ergebnis
    this.offen = this.offen.filter((o) => o !== eintrag)
    if (ergebnis && ergebnis.varianten.length > 0) this.analysen.set(schluessel, wahl?.schliesse(ergebnis) ?? ergebnis)
    else if (lauf === this.lauf && amZug) {
      this.setze({ stoerung: true, rechnet: false })
      return
    }
    if (lauf === this.lauf && wahl?.gezeigt) void this.zeigeFertig(lauf, wahl.gezeigt)
    this.urteileNach(zuege.length)
    // Das Urteil über den Zug davor kann auf diese Analyse gewartet haben.
    this.urteileNach(zuege.length + 1)
    // Wer auf die letzte Bewertung wartet, erfährt auch dann vom Ende der Suchen, wenn keine mehr kam.
    if (this.offen.length === 0) this.setze({})
  }

  /** Zeigt den endgültigen Vorschlag und ergänzt zu kurze Folgen. Was schon zu sehen ist, bleibt, es kommen nur Züge dazu. */
  private async zeigeFertig(lauf: number, stand: Ergebnis): Promise<void> {
    const zuege = this.uci
    const zeige = (plan: Ergebnis, rechnet: boolean) => {
      this.plaene.set(zuege.join(' '), plan)
      this.setze({ analyse: plan, rechnet })
    }
    const kurz = stand.varianten.filter((v) => taugtAlsIdee(v, stand.varianten[0]) && this.istKurz(v.pv))
    zeige(stand, kurz.length > 0)
    if (kurz.length === 0) return
    const weiter = await Promise.all(kurz.map((v) => (
      this.rechneNebenher({ zuege: [...zuege, ...v.pv], optionen: { MultiPV: 1 }, tiefe: FOLGE_TIEFE, bedenkzeitMs: FOLGE_MS })
    )))
    if (lauf !== this.lauf) return
    const varianten = stand.varianten.map((v) => {
      const rest = weiter[kurz.indexOf(v)]?.varianten[0]?.pv
      return rest ? { ...v, pv: [...v.pv, ...rest] } : v
    })
    zeige(weiter.some(Boolean) ? { ...stand, varianten } : stand, false)
  }

  /** Ist die Partie nach diesen Zügen zu Ende, fehlt nichts. */
  private istKurz(pv: string[]): boolean {
    if (pv.length >= FOLGE_LAENGE) return false
    const spiel = this.spiel
    for (const uci of pv) spieleUci(spiel, uci)
    return !spielende(spiel).ende
  }

  /** Hat der Gegner geantwortet wie im letzten Plan, steht dort schon der nächste eigene Zug. */
  private angekuendigt(): string | undefined {
    const [meiner, antwort] = this.uci.slice(-2)
    return this.letzterPlan?.varianten.find(({ pv }) => pv[0] === meiner && pv[1] === antwort)?.pv[2]
  }

  /** Was hat der Gegner vor? Dafür rechnet Stockfish kurz so, als dürfte er noch einmal ziehen. */
  private async sucheDrohung(lauf: number, schluessel: string): Promise<void> {
    const bekannt = this.drohungen.get(schluessel)
    if (bekannt) return this.setze({ drohung: bekannt })
    const fen = stellungFuerDrohung(this.spiel)
    if (!fen) return
    const ergebnis = await this.rechneNebenher({ fen, optionen: { MultiPV: 1 }, tiefe: DROH_TIEFE, bedenkzeitMs: DROH_MS })
    const zeile = ergebnis?.varianten[0]
    if (!zeile) return
    this.drohungen.set(schluessel, zeile)
    if (lauf === this.lauf) this.setze({ drohung: zeile })
  }

  private async rechneNebenher(auftrag: SuchAuftrag): Promise<Ergebnis | null> {
    const suche = this.d.analyse(auftrag)
    this.nebenher.add(suche)
    const ergebnis = await suche.ergebnis
    this.nebenher.delete(suche)
    return ergebnis
  }

  private verwerfeNebenher(): void {
    for (const suche of this.nebenher) suche.verwerfen()
    this.nebenher.clear()
  }

  private verwerfeUrteilsuche(): void {
    this.urteilSuche?.verwerfen()
    this.urteilSuche = null
  }

  /** Was über eine Stellung schon verlässlich bekannt ist, auch aus einer Suche, die noch läuft. */
  private kenne(schluessel: string): Ergebnis | null {
    const laufend = this.offen.find((o) => o.schluessel === schluessel)?.stand() ?? null
    return this.analysen.get(schluessel) ?? (istBrauchbar(laufend) ? laufend : null)
  }

  /** Urteil über den Zug, der zur Stellung mit `n` Zügen geführt hat. null, solange dafür Berechnungen fehlen. */
  private bildeUrteil(n: number, zwischenstand?: Ergebnis): Zugurteil | null {
    if (!this.z || n < 1 || n > this.z.zuege.length) return null
    const uci = this.uci
    const vorher = this.kenne(uci.slice(0, n - 1).join(' '))
    const nachher = this.analysen.get(uci.slice(0, n).join(' ')) ?? zwischenstand ?? null
    const zug = this.z.zuege[n - 1]
    // Ein Zug aus den berechneten Varianten ist dort schon bewertet. Für jeden anderen braucht es die Stellung danach.
    const steht = nachher !== null || vorher?.varianten.some((v) => v.pv[0] === uci[n - 1])
    if (!vorher || (!steht && !new Chess(zug.after).isGameOver() && !this.istRemis(n))) return null
    const davor = n >= 2 ? this.analysen.get(uci.slice(0, n - 2).join(' ')) : undefined
    return beurteile({
      fenVorher: zug.before, uci: uci[n - 1], vorher, nachher, vorzug: this.z.zuege[n - 2],
      theorie: this.d.theorie(zug.before, zug.after),
      gewinnDavor: davor ? 100 - gewinnVon(davor.varianten[0]) : undefined,
    })
  }

  /** Hält das Urteil über den Zug vor der Stellung mit `n` Zügen fest, sobald es feststeht. Danach ändert es sich nicht mehr. */
  private urteileNach(n: number, zwischenstand?: Ergebnis): void {
    if (this.z?.urteile[n - 1]) return
    const urteil = this.bildeUrteil(n, zwischenstand)
    if (!this.z || !urteil) return
    const zug = this.z.zuege[n - 1]
    this.setze({ urteile: this.z.urteile.map((u, i) => (i === n - 1 ? urteil : u)) })
    // Kam das Urteil über den letzten Zug schon anders zustande, darf die kurze Suche dafür niemanden mehr aufhalten.
    if (n === this.z.zuege.length) this.verwerfeUrteilsuche()
    // Die Züge der Eröffnung hat der Spieler in dieser Partie nicht selbst gewählt.
    if (zug.color === this.z.farbe && n > this.z.vorgabe) this.d.beurteilt(zug, this.z.zuege[n - 2] ?? null, urteil, this.z.id)
    if (this.z.ende) this.d.beendet(this.z)
    this.sichere()
  }

  private istRemis(n: number): boolean {
    return spielende(stellungAus((this.z?.zuege ?? []).slice(0, n))).ende
  }

  private verwerfeSuchen(): void {
    for (const o of this.offen) o.suche.verwerfen()
    this.offen = []
    this.verwerfeNebenher()
    this.verwerfeUrteilsuche()
  }

  /** Absicht des Gegners in einer früheren Stellung dieser Partie, falls noch bekannt. */
  drohungNach(n: number): Analysezeile | null {
    return this.drohungen.get(this.uci.slice(0, n).join(' ')) ?? null
  }

  /** Analyse einer früheren Stellung dieser Partie, falls noch bekannt. */
  analyseNach(n: number): Ergebnis | null {
    return this.analysen.get(this.uci.slice(0, n).join(' ')) ?? null
  }
}

/** Baut die Stellung aus der Zugliste auf, damit Wiederholungen erkannt werden. */
export function stellungAus(zuege: Move[]): Chess {
  const spiel = new Chess()
  for (const z of zuege) spiel.move({ from: z.from, to: z.to, promotion: z.promotion })
  return spiel
}
