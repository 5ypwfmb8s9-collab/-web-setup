// Steuerung einer Partie gegen Stockfish, unabhängig von der Oberfläche.
// Der Gegner und die Analyse laufen in getrennten Engines. Jede Antwort wird nur verwendet,
// wenn die Zugfolge noch dieselbe ist: Nach Zurücknehmen oder Neustart sind alte Ergebnisse wertlos.
import { Chess, type Move, type Square } from 'chess.js'
import type { Ergebnis, SuchAuftrag, Suche } from '../engine/EngineClient'
import { stufeZu, type Spielstaerke } from '../engine/stufen'
import type { Analysezeile } from '../engine/uci'
import { stellungFuerDrohung } from '../coach/bester'
import { beurteile, type Zugurteil } from '../coach/einstufung'
import { gewinnVon } from '../engine/gewinn'
import { spieleUci, uciVon } from '../game/notation'
import { spielende, zugAusfuehren, type Umwandlung } from '../game/rules'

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
  /** Zugfolgen bis zum letzten gezählten Zug, die durch Zurücknehmen verlassen wurden. Wer darin wieder zieht, zieht zum zweiten Mal. */
  verlassen: string[]
  ende: PartieEnde | null
  gegnerDenkt: boolean
  /** Analyse der aktuellen Stellung (Spieler am Zug). Sie wird während der Suche genauer. */
  analyse: Ergebnis | null
  /** Rechnet Stockfish noch an dieser Stellung? */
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
  verlassen?: string[]
  aufgegeben?: boolean
}

export interface Dienste {
  analyse: (auftrag: SuchAuftrag) => Suche
  gegnerZug: (zuege: string[], stufe: Spielstaerke) => Promise<string | null>
  /** Wie lange und wie tief Stockfish für Vorschläge rechnen darf. */
  grenzen: () => { ms: number; tiefe: number }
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
  tiefe: number
}

const VARIANTEN = 3
/** Mindestsuche vor dem Zug, falls der Spieler sofort zieht. Langsame Handys brauchen dafür länger. */
const MINDEST_TIEFE = 12
const MINDEST_MS = 2400
const PRUEF_MS = 60
const URTEIL_TIEFE = 15
const MELDE_ABSTAND_MS = 900
/** Suche nach dem eigenen Zug, während der Gegner überlegt. */
const NACHHER_MS = 900
/** Kurze Suche nach der Absicht des Gegners, bevor die eigentliche Analyse beginnt. */
const DROH_MS = 300
const DROH_TIEFE = 14
/** Der Gegner antwortet nie schneller, damit der eigene Zug in Ruhe ankommt. */
const GEGNER_PAUSE_MS = 550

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
  private drohungen = new Map<string, Analysezeile>()
  private drohSuche: Suche | null = null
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
      hilfen: p.hilfen ?? [], verworfen: p.verworfen ?? [], verlassen: p.verlassen ?? [], ende: null, gegnerDenkt: false, analyse: null, drohung: null, rechnet: false, stoerung: false,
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
    if (this.zweiterVersuch) this.z = { ...this.z, hilfen: mitHilfeBei(this.z.hilfen, this.z.zuege.length) }
    this.haengeAn(zug)
    return zug
  }

  /** Der Coach zeigt zu dieser Stellung Züge. Der nächste eigene zählt nicht für die Elo, auch wenn man vorher die App schließt. */
  merkeHilfe(): void {
    if (!this.z || !this.spielerAmZug || this.z.hilfen.includes(this.z.zuege.length)) return
    this.setze({ hilfen: mitHilfeBei(this.z.hilfen, this.z.zuege.length) })
    this.sichere()
  }

  /** Hat der Spieler in genau dieser Stellung schon einmal gezogen und den Zug zurückgenommen? */
  private get zweiterVersuch(): boolean {
    const bisher = this.uci.join(' ')
    return Boolean(this.z?.verlassen.some((l) => l !== bisher && `${l} `.startsWith(bisher && `${bisher} `)))
  }

  private haengeAn(zug: Move): void {
    if (!this.z) return
    // Die Suche der alten Stellung wird nicht verworfen: Ihr Ergebnis braucht der Coach für das Urteil.
    void this.beendeVorherSuche()
    this.verwerfeDrohsuche()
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
    // Zum zweiten Mal zieht nur, wessen erster Zug schon gezählt hat oder zur Eröffnung gehörte. Wer so schnell
    // zurücknimmt, dass es noch kein Urteil gibt, hat noch einen Versuch. So zählt jede Stellung genau einmal.
    const { zuege, urteile, farbe, vorgabe } = this.z
    const gezaehlt = zuege.findLastIndex((z, i) => i >= n && z.color === farbe && (i < vorgabe || urteile[i] !== null))
    const neu = this.z.ende
      // Eine beendete Partie ist gespeichert und bleibt, wie sie war. Von hier an ist es eine neue mit gleichem Stamm.
      ? { id: `${stammVon(this.z.id)}~${Date.now()}`, beginn: new Date().toISOString(), verworfen: [], verlassen: [] }
      : { verworfen: [...this.z.verworfen, ...eigeneWertungen(this.z, n, true)], verlassen: gezaehlt < 0 ? this.z.verlassen : [...this.z.verlassen, this.uci.slice(0, gezaehlt + 1).join(' ')] }
    this.z = { ...this.z, ...neu, hilfen: this.z.hilfen.filter((i) => i <= n), vorgabe: Math.min(vorgabe, n), zuege: this.z.zuege.slice(0, n), urteile: this.z.urteile.slice(0, n), ende: null, analyse: null, drohung: null, rechnet: false, stoerung: false }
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
    this.verwerfeDrohsuche()
    this.schliesse({ ergebnis: 'niederlage', text: 'Du hast aufgegeben.' })
  }

  /** Hält alle Berechnungen an, wenn die Partie nicht mehr zu sehen ist. */
  pausiere(): void {
    // Nach dem Ende läuft höchstens noch die kurze Suche zum letzten Zug. Sie gehört zur Einschätzung der Partie.
    if (this.z?.ende) return
    this.lauf++
    this.verwerfeSuchen()
    if (this.z) this.setze({ gegnerDenkt: false, rechnet: false })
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
      const eintrag: OffeneSuche = { suche: this.d.analyse({ zuege, optionen: { MultiPV: VARIANTEN }, tiefe: URTEIL_TIEFE, bedenkzeitMs: NACHHER_MS }), tiefe: MINDEST_TIEFE }
      this.offen.push(eintrag)
      void eintrag.suche.ergebnis.then((e) => {
        this.offen = this.offen.filter((o) => o !== eintrag)
        if (!e || e.varianten.length === 0) return this.setze({})
        this.analysen.set(zuege.join(' '), e)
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
    const { id, beginn, farbe, stufe, lernmodus, start, vorgabe, urteile, hilfen, verworfen, verlassen } = this.z
    this.d.sichere({ id, beginn, farbe, stufe, lernmodus, start, vorgabe, uci: this.uci, urteile, hilfen, verworfen, verlassen })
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
    void this.analysiere(lauf)
    if (!amZug) void this.antworte(lauf)
  }

  private async antworte(lauf: number): Promise<void> {
    if (!this.z) return
    const stufe = stufeZu(this.z.stufe)
    const zuege = this.uci
    const pause = this.d.warte(GEGNER_PAUSE_MS)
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
    for (let t = 0; t < MINDEST_MS && s.tiefe < MINDEST_TIEFE && this.offen.includes(s); t += PRUEF_MS) await this.d.warte(PRUEF_MS)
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
        this.setze({ analyse: bekannt, rechnet: false })
        void this.sucheDrohung(lauf, schluessel)
      }
      this.urteileNach(zuege.length)
      return
    }
    let gemeldet = 0
    const grenzen = this.d.grenzen()
    if (amZug) void this.sucheDrohung(lauf, schluessel)
    const auftrag: SuchAuftrag = {
      zuege,
      optionen: { MultiPV: VARIANTEN },
      tiefe: grenzen.tiefe,
      bedenkzeitMs: amZug ? grenzen.ms : NACHHER_MS,
      beiStand: (stand) => {
        eintrag.tiefe = stand.tiefe
        // Vorschläge erscheinen, sobald sie verlässlich sind, und werden danach in Ruhe genauer.
        if (lauf !== this.lauf || !amZug || stand.tiefe < MINDEST_TIEFE || Date.now() - gemeldet < MELDE_ABSTAND_MS) return
        gemeldet = Date.now()
        this.setze({ analyse: stand })
        // Ab dieser Tiefe reicht es für ein Urteil über den Zug des Gegners, die Suche läuft weiter.
        if (stand.tiefe >= URTEIL_TIEFE) this.urteileNach(zuege.length, stand)
      },
    }
    // Wartet hinter einer noch laufenden Suche, die Reihenfolge regelt die Engine-Schlange.
    const eintrag: OffeneSuche = { suche: undefined as unknown as Suche, tiefe: 0 }
    eintrag.suche = this.d.analyse(auftrag)
    this.offen.push(eintrag)
    if (amZug) this.setze({ rechnet: true })
    const ergebnis = await eintrag.suche.ergebnis
    this.offen = this.offen.filter((o) => o !== eintrag)
    if (ergebnis && ergebnis.varianten.length > 0) this.analysen.set(schluessel, ergebnis)
    else if (lauf === this.lauf && amZug) {
      this.setze({ stoerung: true, rechnet: false })
      return
    }
    if (lauf === this.lauf && amZug && ergebnis) this.setze({ analyse: ergebnis, rechnet: false })
    this.urteileNach(zuege.length)
    // Das Urteil über den Zug davor kann auf diese Analyse gewartet haben.
    this.urteileNach(zuege.length + 1)
    // Wer auf die letzte Bewertung wartet, erfährt auch dann vom Ende der Suchen, wenn keine mehr kam.
    if (this.offen.length === 0) this.setze({})
  }

  /** Was hat der Gegner vor? Dafür rechnet Stockfish kurz so, als dürfte er noch einmal ziehen. */
  private async sucheDrohung(lauf: number, schluessel: string): Promise<void> {
    const bekannt = this.drohungen.get(schluessel)
    if (bekannt) return this.setze({ drohung: bekannt })
    const fen = stellungFuerDrohung(this.spiel)
    if (!fen) return
    const suche = this.d.analyse({ fen, optionen: { MultiPV: 1 }, tiefe: DROH_TIEFE, bedenkzeitMs: DROH_MS })
    this.drohSuche = suche
    const ergebnis = await suche.ergebnis
    if (this.drohSuche === suche) this.drohSuche = null
    const zeile = ergebnis?.varianten[0]
    if (!zeile) return
    this.drohungen.set(schluessel, zeile)
    if (lauf === this.lauf) this.setze({ drohung: zeile })
  }

  private verwerfeDrohsuche(): void {
    this.drohSuche?.verwerfen()
    this.drohSuche = null
  }

  /** Beurteilt den Zug, der zur Stellung mit `n` Zügen geführt hat, sobald beide Analysen da sind. */
  private urteileNach(n: number, zwischenstand?: Ergebnis): void {
    if (!this.z || n < 1 || n > this.z.zuege.length || this.z.urteile[n - 1]) return
    const uci = this.uci
    const vorher = this.analysen.get(uci.slice(0, n - 1).join(' '))
    const nachher = this.analysen.get(uci.slice(0, n).join(' ')) ?? zwischenstand ?? null
    const zug = this.z.zuege[n - 1]
    if (!vorher || (!nachher && !new Chess(zug.after).isGameOver() && !this.istRemis(n))) return
    const davor = n >= 2 ? this.analysen.get(uci.slice(0, n - 2).join(' ')) : undefined
    const urteil = beurteile({
      fenVorher: zug.before, uci: uci[n - 1], vorher, nachher, vorzug: this.z.zuege[n - 2],
      theorie: this.d.theorie(zug.before, zug.after),
      gewinnDavor: davor ? 100 - gewinnVon(davor.varianten[0]) : undefined,
    })
    if (!urteil) return
    this.setze({ urteile: this.z.urteile.map((u, i) => (i === n - 1 ? urteil : u)) })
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
    this.verwerfeDrohsuche()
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
