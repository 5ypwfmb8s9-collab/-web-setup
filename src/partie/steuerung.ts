// Steuerung einer Partie gegen Stockfish, unabhängig von der Oberfläche.
// Der Gegner und die Analyse laufen in getrennten Engines. Jede Antwort wird nur verwendet,
// wenn die Zugfolge noch dieselbe ist: Nach Zurücknehmen oder Neustart sind alte Ergebnisse wertlos.
import { Chess, type Move, type Square } from 'chess.js'
import type { Ergebnis, SuchAuftrag, Suche } from '../engine/EngineClient'
import { stufeZu, type Spielstaerke } from '../engine/stufen'
import { beurteile, type Zugurteil } from '../coach/einstufung'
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
  zuege: Move[]
  /** Urteil je Halbzug, null solange noch gerechnet wird. */
  urteile: (Zugurteil | null)[]
  ende: PartieEnde | null
  gegnerDenkt: boolean
  /** Analyse der aktuellen Stellung (Spieler am Zug). Sie wird während der Suche genauer. */
  analyse: Ergebnis | null
  /** Rechnet Stockfish noch an dieser Stellung? */
  rechnet: boolean
  stoerung: boolean
}

/** So liegt eine laufende Partie im Speicher. */
export interface PartieSicherung {
  id: string
  beginn: string
  farbe: Farbe
  stufe: number
  lernmodus: boolean
  uci: string[]
  urteile: (Zugurteil | null)[]
  aufgegeben?: boolean
}

export interface Dienste {
  analyse: (auftrag: SuchAuftrag) => Suche
  gegnerZug: (zuege: string[], stufe: Spielstaerke) => Promise<string | null>
  /** Wie lange und wie tief Stockfish für Vorschläge rechnen darf. */
  grenzen: () => { ms: number; tiefe: number }
  warte: (ms: number) => Promise<void>
  sichere: (p: PartieSicherung | null) => void
  beendet: (p: PartieZustand) => void
}

interface OffeneSuche {
  suche: Suche
  tiefe: number
}

const VARIANTEN = 3
/** Mindestsuche vor dem Zug, falls der Spieler sofort zieht. */
const MINDEST_TIEFE = 12
const MINDEST_MS = 700
const URTEIL_TIEFE = 15
const MELDE_ABSTAND_MS = 900
/** Suche nach dem eigenen Zug, während der Gegner überlegt. */
const NACHHER_MS = 900
/** Der Gegner antwortet nie schneller, damit der eigene Zug in Ruhe ankommt. */
const GEGNER_PAUSE_MS = 550

export class PartieSteuerung {
  private d: Dienste
  private z: PartieZustand | null = null
  private hoerer = new Set<() => void>()
  private analysen = new Map<string, Ergebnis>()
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

  neu(o: { farbe: Farbe; stufe: number; lernmodus: boolean }, rechnen = true): void {
    this.lade({ id: `partie-${Date.now()}`, beginn: new Date().toISOString(), ...o, uci: [], urteile: [] }, rechnen)
  }

  /** Setzt eine gespeicherte Partie fort oder beginnt eine neue. Ohne `rechnen` geht es erst mit setzeFort() weiter. */
  lade(p: PartieSicherung, rechnen = true): void {
    this.verwerfeSuchen()
    this.analysen.clear()
    const spiel = new Chess()
    const zuege: Move[] = []
    for (const u of p.uci) {
      const zug = spieleUci(spiel, u)
      if (!zug) break
      zuege.push(zug)
    }
    this.z = {
      id: p.id, beginn: p.beginn, farbe: p.farbe, stufe: p.stufe, lernmodus: p.lernmodus,
      zuege, urteile: zuege.map((_, i) => p.urteile[i] ?? null),
      ende: null, gegnerDenkt: false, analyse: null, rechnet: false, stoerung: false,
    }
    if (rechnen) this.nachAenderung()
    else this.setze({})
  }

  setzeLernmodus(an: boolean): void {
    this.setze({ lernmodus: an })
    this.sichere()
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
    this.haengeAn(zug)
    return zug
  }

  private haengeAn(zug: Move): void {
    if (!this.z) return
    // Die Suche der alten Stellung wird nicht verworfen: Ihr Ergebnis braucht der Coach für das Urteil.
    void this.beendeVorherSuche()
    this.z = { ...this.z, zuege: [...this.z.zuege, zug], urteile: [...this.z.urteile, null], analyse: null, rechnet: false }
    this.nachAenderung()
  }

  /** Nimmt den letzten eigenen Zug samt Antwort zurück. */
  zurueck(): void {
    if (!this.z || !this.kannZurueck) return
    const { zuege, urteile, farbe } = this.z
    let n = zuege.length - 1
    while (n > 0 && (n % 2 === 0 ? 'w' : 'b') !== farbe) n--
    this.verwerfeSuchen()
    this.z = { ...this.z, zuege: zuege.slice(0, n), urteile: urteile.slice(0, n), ende: null, analyse: null, rechnet: false }
    this.nachAenderung()
  }

  get kannZurueck(): boolean {
    if (!this.z) return false
    // Als Schwarz gehört der erste Zug dem Gegner, der bleibt stehen.
    return this.z.zuege.length > (this.z.farbe === 'w' ? 0 : 1)
  }

  neustart(): void {
    if (this.z) this.neu({ farbe: this.z.farbe, stufe: this.z.stufe, lernmodus: this.z.lernmodus })
  }

  aufgeben(): void {
    if (!this.z || this.z.ende) return
    this.lauf++
    this.verwerfeSuchen()
    this.schliesse({ ergebnis: 'niederlage', text: 'Du hast aufgegeben.' })
  }

  /** Hält alle Berechnungen an, wenn die Partie nicht mehr zu sehen ist. */
  pausiere(): void {
    this.lauf++
    this.verwerfeSuchen()
    if (this.z) this.setze({ gegnerDenkt: false, rechnet: false })
  }

  /** Rechnet weiter, sobald die Partie wieder zu sehen ist. */
  setzeFort(): void {
    if (this.z && !this.z.ende) this.nachAenderung()
  }

  /** Startet nach einer Störung alles neu, was gerade fehlt. */
  erneut(): void {
    this.setze({ stoerung: false })
    this.nachAenderung()
  }

  private schliesse(ende: PartieEnde): void {
    this.setze({ ende, gegnerDenkt: false })
    this.d.sichere(null)
    if (this.z) this.d.beendet(this.z)
  }

  private sichere(): void {
    if (!this.z || this.z.ende) return
    const { id, beginn, farbe, stufe, lernmodus, urteile } = this.z
    this.d.sichere({ id, beginn, farbe, stufe, lernmodus, uci: this.uci, urteile })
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
    const bis = Date.now() + MINDEST_MS
    while (s.tiefe < MINDEST_TIEFE && Date.now() < bis && this.offen.includes(s)) await this.d.warte(60)
    s.suche.stoppen()
  }

  private async analysiere(lauf: number): Promise<void> {
    if (!this.z) return
    const zuege = this.uci
    const schluessel = zuege.join(' ')
    const amZug = this.spielerAmZug
    const bekannt = this.analysen.get(schluessel)
    if (bekannt) {
      if (amZug) this.setze({ analyse: bekannt, rechnet: false })
      this.urteileNach(zuege.length)
      return
    }
    let gemeldet = 0
    const grenzen = this.d.grenzen()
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
  }

  /** Beurteilt den Zug, der zur Stellung mit `n` Zügen geführt hat, sobald beide Analysen da sind. */
  private urteileNach(n: number, zwischenstand?: Ergebnis): void {
    if (!this.z || n < 1 || n > this.z.zuege.length || this.z.urteile[n - 1]) return
    const uci = this.uci
    const vorher = this.analysen.get(uci.slice(0, n - 1).join(' '))
    const nachher = this.analysen.get(uci.slice(0, n).join(' ')) ?? zwischenstand ?? null
    const zug = this.z.zuege[n - 1]
    if (!vorher || (!nachher && !new Chess(zug.after).isGameOver() && !this.istRemis(n))) return
    const urteil = beurteile({ fenVorher: zug.before, uci: uci[n - 1], vorher, nachher, vorzug: this.z.zuege[n - 2] })
    this.setze({ urteile: this.z.urteile.map((u, i) => (i === n - 1 ? urteil : u)) })
    this.sichere()
  }

  private istRemis(n: number): boolean {
    return spielende(stellungAus((this.z?.zuege ?? []).slice(0, n))).ende
  }

  private verwerfeSuchen(): void {
    for (const o of this.offen) o.suche.verwerfen()
    this.offen = []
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
