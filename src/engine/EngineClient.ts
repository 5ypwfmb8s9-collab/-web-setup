// Stockfish läuft in einem Web Worker. Der Client reiht Suchen in eine Schlange, damit immer
// nur eine läuft. Es gibt zwei Arten, eine Suche zu beenden:
// - stoppen: Die Engine hört sofort auf, das bisher beste Ergebnis zählt. Wartet die Suche noch,
//   wird sie als sehr kurze Suche nachgeholt, damit jede Stellung ein Ergebnis bekommt.
// - verwerfen: Das Ergebnis ist veraltet und wird nie gemeldet.
import { leseBestmove, leseInfo, type Analysezeile } from './uci'

export interface Ergebnis {
  bestzug: string | null
  /** Varianten, beste zuerst. Jede stammt aus der tiefsten vollständigen Suche. */
  varianten: Analysezeile[]
  tiefe: number
}

export interface SuchAuftrag {
  /** Startstellung der Partie. Ohne Angabe gilt die Grundstellung. */
  fen?: string
  /** Züge ab der Startstellung (UCI). So kennt die Engine auch Stellungswiederholungen. */
  zuege?: string[]
  /** Optionen, die vor dieser Suche gelten sollen, z. B. { MultiPV: 3 }. */
  optionen?: Record<string, number>
  tiefe?: number
  bedenkzeitMs?: number
  /** Zwischenstände, jeweils nach einer vollständig berechneten Tiefe. */
  beiStand?: (stand: Ergebnis) => void
}

export interface Suche {
  /** Ergebnis oder null, wenn die Suche verworfen wurde oder die Engine ausgefallen ist. */
  ergebnis: Promise<Ergebnis | null>
  stoppen(): void
  verwerfen(): void
}

interface Eintrag {
  befehle: string[]
  ende: (zeile: string) => boolean
  varianten: Map<number, Analysezeile>
  erwartet: number
  beiStand?: (stand: Ergebnis) => void
  fertig: (e: Ergebnis | null) => void
  verworfen: boolean
  /** Vor dem Start gestoppt: nur noch kurz suchen. */
  kurz?: boolean
}

const KURZE_SUCHE = 'go depth 10 movetime 250'

export function positionsBefehl(fen: string | undefined, zuege: string[] | undefined): string {
  const start = fen ? `position fen ${fen}` : 'position startpos'
  return zuege && zuege.length > 0 ? `${start} moves ${zuege.join(' ')}` : start
}

export class EngineClient {
  private worker: Worker
  private schlange: Eintrag[] = []
  private aktuell: Eintrag | null = null
  private gesetzt = new Map<string, number>()
  private ausgefallen = false
  private beiAusfall?: () => void

  constructor(erzeuge: () => Worker, beiAusfall?: () => void) {
    this.beiAusfall = beiAusfall
    this.worker = erzeuge()
    this.worker.onmessage = (e: MessageEvent<unknown>) => {
      for (const zeile of String(e.data).split('\n')) this.verarbeite(zeile.trim())
    }
    this.worker.onerror = () => this.ausfall()
  }

  get hatFehler(): boolean {
    return this.ausgefallen
  }

  /** Rechnet gerade nichts, dessen Ergebnis noch jemand braucht? */
  get frei(): boolean {
    return this.schlange.length === 0 && (!this.aktuell || this.aktuell.verworfen)
  }

  /** Startet die Engine und setzt feste Optionen. Meldet true, sobald sie bereit ist. */
  async starten(optionen: Record<string, number> = {}): Promise<boolean> {
    const bereit = await this.befehl(['uci', ...this.optionsBefehle(optionen), 'isready'])
    return bereit
  }

  /** Leert die Hash-Tabelle für eine neue Partie. */
  neuePartie(): Promise<boolean> {
    return this.befehl(['ucinewgame', 'isready'])
  }

  /** Reiht eine Suche ein. */
  suche(auftrag: SuchAuftrag): Suche {
    const optionen = auftrag.optionen ?? {}
    const grenzen = [
      auftrag.tiefe ? `depth ${auftrag.tiefe}` : '',
      auftrag.bedenkzeitMs ? `movetime ${Math.max(20, Math.round(auftrag.bedenkzeitMs))}` : '',
    ].filter(Boolean)
    let eintrag!: Eintrag
    const ergebnis = new Promise<Ergebnis | null>((resolve) => {
      eintrag = {
        // Optionen erst beim Start der Suche berechnen, damit sie zum Stand der Engine passen.
        befehle: [],
        ende: (z) => z.startsWith('bestmove'),
        varianten: new Map(),
        erwartet: optionen.MultiPV ?? this.gesetzt.get('MultiPV') ?? 1,
        beiStand: auftrag.beiStand,
        fertig: resolve,
        verworfen: false,
      }
      if (this.ausgefallen) {
        resolve(null)
        return
      }
      this.einreihen(eintrag, () => [
        ...this.optionsBefehle(optionen),
        positionsBefehl(auftrag.fen, auftrag.zuege),
        eintrag.kurz ? KURZE_SUCHE : `go ${grenzen.join(' ') || 'depth 12'}`,
      ])
    })
    return {
      ergebnis,
      stoppen: () => this.beende(eintrag, false),
      verwerfen: () => this.beende(eintrag, true),
    }
  }

  /** Verwirft alle laufenden und wartenden Suchen. */
  abbrechen(): void {
    for (const e of [...this.schlange]) this.beende(e, true)
    if (this.aktuell) this.beende(this.aktuell, true)
  }

  beenden(): void {
    this.abbrechen()
    this.ausgefallen = true
    this.worker.terminate()
  }

  private optionsBefehle(optionen: Record<string, number>): string[] {
    const befehle: string[] = []
    for (const [name, wert] of Object.entries(optionen)) {
      if (this.gesetzt.get(name) === wert) continue
      this.gesetzt.set(name, wert)
      befehle.push(`setoption name ${name} value ${wert}`)
    }
    return befehle
  }

  private befehl(befehle: string[]): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.ausgefallen) {
        resolve(false)
        return
      }
      this.einreihen(
        {
          befehle: [],
          ende: (z) => z === 'readyok',
          varianten: new Map(),
          erwartet: 1,
          fertig: (e) => resolve(e !== null),
          verworfen: false,
        },
        () => befehle,
      )
    })
  }

  private bau = new WeakMap<Eintrag, () => string[]>()

  private einreihen(eintrag: Eintrag, befehle: () => string[]): void {
    this.bau.set(eintrag, befehle)
    this.schlange.push(eintrag)
    this.naechster()
  }

  private naechster(): void {
    if (this.aktuell || this.ausgefallen) return
    const eintrag = this.schlange.shift()
    if (!eintrag) return
    this.aktuell = eintrag
    eintrag.befehle = this.bau.get(eintrag)?.() ?? []
    for (const b of eintrag.befehle) this.worker.postMessage(b)
  }

  private beende(eintrag: Eintrag, verwerfen: boolean): void {
    if (eintrag.verworfen) return
    const wartend = this.schlange.indexOf(eintrag)
    if (wartend >= 0) {
      if (!verwerfen) {
        eintrag.kurz = true
        return
      }
      this.schlange.splice(wartend, 1)
      eintrag.verworfen = true
      eintrag.fertig(null)
      return
    }
    if (this.aktuell !== eintrag) return
    if (verwerfen) {
      // Der Eintrag bleibt „aktuell“, bis sein bestmove kommt. So landet es nie bei der nächsten Suche.
      eintrag.verworfen = true
      eintrag.fertig(null)
    }
    this.worker.postMessage('stop')
  }

  private stand(eintrag: Eintrag): Ergebnis {
    const varianten = [...eintrag.varianten.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v)
    return { bestzug: varianten[0]?.pv[0] ?? null, varianten, tiefe: varianten[0]?.tiefe ?? 0 }
  }

  private verarbeite(zeile: string): void {
    const eintrag = this.aktuell
    if (!eintrag || !zeile) return
    const info = eintrag.verworfen ? null : leseInfo(zeile)
    if (info) {
      const nr = info.mehrfachNr ?? 1
      eintrag.varianten.set(nr, info)
      if (eintrag.beiStand) {
        const tiefen = [...eintrag.varianten.values()].map((v) => v.tiefe)
        const vollstaendig = nr === eintrag.varianten.size && tiefen.every((t) => t === info.tiefe)
        if (vollstaendig) eintrag.beiStand(this.stand(eintrag))
      }
      return
    }
    if (!eintrag.ende(zeile)) return
    this.aktuell = null
    if (!eintrag.verworfen) {
      const stand = this.stand(eintrag)
      eintrag.fertig({ ...stand, bestzug: leseBestmove(zeile) ?? stand.bestzug })
    }
    this.naechster()
  }

  private ausfall(): void {
    if (this.ausgefallen) return
    this.ausgefallen = true
    const alle = [...this.schlange, ...(this.aktuell ? [this.aktuell] : [])]
    this.schlange = []
    this.aktuell = null
    for (const e of alle) if (!e.verworfen) e.fertig(null)
    this.beiAusfall?.()
  }
}
