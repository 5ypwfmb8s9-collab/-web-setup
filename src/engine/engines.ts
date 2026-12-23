// Zwei getrennte Stockfish-Instanzen:
// - Der Gegner spielt gedrosselt (Skill Level) und bekommt nur kurze Bedenkzeit.
// - Die Analyse läuft immer mit voller Stärke. Ihr Skill Level wird nie verändert, damit
//   Vorschläge und Bewertungen des Coachs nie von der gewählten Spielstärke abhängen.
import { EngineClient, type Ergebnis, type SuchAuftrag, type Suche } from './EngineClient'
import { STANDARD_NETZ, grossesNetz, kleinesNetz, type Netz } from './netz'
import type { Spielstaerke } from './stufen'

export type EngineStatus = 'aus' | 'laedt' | 'bereit' | 'fehler'

/** Größe der Hash-Tabelle in MB. Mehr hilft bei langen Analysen, kostet aber Speicher auf dem Handy. */
const HASH_ANALYSE = 64
const HASH_GEGNER = 16
/** So lange darf eine Suche über ihre Bedenkzeit hinaus brauchen, bevor die Engine neu startet. */
const WARTEFRIST_MS = 15_000
/** Meldet sich die Engine nach dem Start so lange nicht, gilt der Start als gescheitert. */
const STARTFRIST_MS = 30_000

/** Das große Netz auf dem Weg zum Einsatz. */
interface Nachfolger { client: EngineClient | null; bereit: boolean }

export class EnginePlatz {
  private client: EngineClient | null = null
  private start: Promise<EngineClient | null> | null = null
  private startNr = 0
  private hoerer = new Set<() => void>()
  private hash: number
  private gewuenscht: Netz = STANDARD_NETZ
  /** Mit diesem Netz rechnet `client`. */
  private laeuft: Netz = 'lite'
  private nachfolger: Nachfolger | null = null
  status: EngineStatus = 'aus'
  /** Das große Netz ist auf diesem Gerät nicht gestartet, meist wegen zu wenig Arbeitsspeicher. */
  zuGross = false

  constructor(hash: number) {
    this.hash = hash
  }

  beobachte = (f: () => void): (() => void) => {
    this.hoerer.add(f)
    return () => this.hoerer.delete(f)
  }

  private melde() {
    for (const f of this.hoerer) f()
  }

  private setze(status: EngineStatus) {
    if (this.status === status) return
    this.status = status
    this.melde()
  }

  /** Wechselt das Netz. Eine laufende Suche endet noch mit dem alten, danach rechnet das neue. */
  setzeNetz(netz: Netz) {
    this.zuGross = false
    this.gewuenscht = netz
    if (netz === 'lite') this.verwirfNachfolger()
    else if (this.status === 'bereit') void this.starteGross()
    this.melde()
  }

  /** Startet die Engine, falls nötig. Nach einem Ausfall wird beim nächsten Aufruf neu gestartet. */
  bereit(): Promise<EngineClient | null> {
    if (this.client?.hatFehler || (this.client?.frei && this.laeuft !== this.gewuenscht && this.gewuenscht === 'lite')) this.stoppen()
    this.uebergib()
    this.start ??= this.starte()
    return this.start
  }

  /** Das kleine Netz startet sofort und rechnet los. Das große braucht länger und löst es dann ab. */
  private async starte(): Promise<EngineClient | null> {
    const nr = ++this.startNr
    this.laeuft = 'lite'
    this.setze('laedt')
    const c = await this.baue(kleinesNetz(), (neu) => { this.client = neu })
    if (nr !== this.startNr) return null
    if (!c) {
      this.client = null
      this.start = null
      this.setze('fehler')
      return null
    }
    this.setze('bereit')
    void this.starteGross()
    return c
  }

  private async starteGross(): Promise<void> {
    if (this.gewuenscht !== 'voll' || this.laeuft === 'voll' || this.zuGross || this.nachfolger) return
    const platz: Nachfolger = { client: null, bereit: false }
    this.nachfolger = platz
    const netz = await grossesNetz()
    if (this.nachfolger !== platz) return netz?.freigeben()
    if (!netz) {
      this.nachfolger = null
      return
    }
    const c = await this.baue(netz.adresse, (neu) => { platz.client = neu })
    netz.freigeben()
    if (this.nachfolger !== platz) return
    if (!c) {
      this.nachfolger = null
      this.zuGross = true
      this.melde()
      return
    }
    platz.bereit = true
    this.uebergib()
  }

  /** Das große Netz übernimmt, sobald es bereit ist und das kleine nichts mehr zu tun hat. */
  private uebergib() {
    if (!this.nachfolger?.bereit || !this.client?.frei) return
    this.client.beenden()
    this.client = this.nachfolger.client
    this.start = Promise.resolve(this.client)
    this.laeuft = 'voll'
    this.nachfolger = null
  }

  private verwirfNachfolger() {
    this.nachfolger?.client?.beenden()
    this.nachfolger = null
  }

  /** Startet eine Engine und wartet, bis sie sich meldet. Null, wenn sie das nicht tut. */
  private async baue(adresse: string, merke: (c: EngineClient) => void): Promise<EngineClient | null> {
    const c: EngineClient = new EngineClient(() => new Worker(adresse), () => { if (this.client === c && this.status === 'bereit') this.setze('fehler') })
    merke(c)
    let wecker: ReturnType<typeof setTimeout> | undefined
    const frist = new Promise<false>((r) => { wecker = setTimeout(() => r(false), STARTFRIST_MS) })
    const ok = await Promise.race([c.starten({ Hash: this.hash }), frist])
    clearTimeout(wecker)
    if (ok) return c
    c.beenden()
    return null
  }

  /** Beendet die Engine. Beim nächsten Aufruf startet sie mit dem eingestellten Netz neu. */
  stoppen() {
    this.startNr++
    this.client?.beenden()
    this.verwirfNachfolger()
    this.client = null
    this.start = null
    this.setze('aus')
  }

  /** Suche starten, sobald die Engine bereit ist. */
  suche(auftrag: SuchAuftrag): Suche {
    let echte: Suche | null = null
    let beendet: 'stoppen' | 'verwerfen' | null = null
    const ergebnis = this.bereit().then((client): Promise<Ergebnis | null> | null => {
      if (!client || beendet === 'verwerfen') return null
      echte = client.suche(auftrag)
      if (beendet === 'stoppen') echte.stoppen()
      // Handys beenden Worker im Hintergrund manchmal lautlos. Dann hilft nur ein Neustart.
      let wecker: ReturnType<typeof setTimeout> | undefined
      const zuSpaet = new Promise<null>((r) => {
        wecker = setTimeout(() => {
          if (this.client === client) this.stoppen()
          r(null)
        }, (auftrag.bedenkzeitMs ?? 10_000) + WARTEFRIST_MS)
      })
      return Promise.race([echte.ergebnis, zuSpaet]).finally(() => {
        clearTimeout(wecker)
        this.uebergib()
      })
    })
    return {
      ergebnis,
      stoppen: () => {
        beendet ??= 'stoppen'
        echte?.stoppen()
      },
      verwerfen: () => {
        beendet = 'verwerfen'
        echte?.verwerfen()
      },
    }
  }
}

export const analyseEngine = new EnginePlatz(HASH_ANALYSE)
export const gegnerEngine = new EnginePlatz(HASH_GEGNER)

/** Zug des Gegners in der gewählten Spielstärke. */
export async function gegnerZug(zuege: string[], stufe: Spielstaerke, fen?: string): Promise<string | null> {
  const e = await gegnerEngine.suche({
    fen,
    zuege,
    optionen: { 'Skill Level': stufe.skill, MultiPV: 1 },
    bedenkzeitMs: stufe.bedenkzeitMs,
  }).ergebnis
  return e?.bestzug ?? null
}
