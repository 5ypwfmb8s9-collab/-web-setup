// Stockfish läuft in einem Web Worker. Der Client reiht Anfragen in eine Schlange,
// damit immer nur eine Suche läuft. Abbrechen verwirft alte Antworten sicher.
import { leseBestmove, leseInfo, type Analysezeile } from './uci'

export interface Analyseergebnis {
  bestzug: string | null
  /** Letzte und tiefste Analysezeile der Suche (bester Zug). */
  info: Analysezeile | null
  /** Zweitbeste Variante, falls die Engine sie geliefert hat. */
  zweit: Analysezeile | null
}

interface Auftrag {
  befehle: string[]
  ende: (zeile: string) => boolean
  letzteInfo: Analysezeile | null
  /** Zweitbeste Variante (MultiPV 2), nur bei Analysen gesetzt. */
  zweiteInfo: Analysezeile | null
  fertig: (ergebnis: Analyseergebnis | null) => void
}

export class EngineClient {
  private worker: Worker
  private schlange: Auftrag[] = []
  private aktuell: Auftrag | null = null
  /** Nach einem Abbruch warten wir auf das bestmove der gestoppten Suche und verwerfen es. */
  private wartetAufStopp = false
  private fehler: string | null = null

  constructor(erzeuge: () => Worker = () => new Worker(`${import.meta.env.BASE_URL}engine/stockfish.js`)) {
    this.worker = erzeuge()
    this.worker.onmessage = (e: MessageEvent<string>) => this.verarbeite(String(e.data))
    this.worker.onerror = () => {
      this.fehler = 'Die Engine konnte nicht gestartet werden.'
      this.leere()
    }
  }

  get status(): 'laedt' | 'bereit' | 'fehler' {
    return this.fehler ? 'fehler' : this.istBereit ? 'bereit' : 'laedt'
  }

  private istBereit = false

  /** Startet die Engine und wartet auf "readyok". */
  init(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.einreihen({
        befehle: ['uci', 'isready'],
        ende: (z) => z === 'readyok',
        letzteInfo: null,
        zweiteInfo: null,
        fertig: (ergebnis) => {
          if (ergebnis === null) {
            reject(new Error('Die Engine wurde vor dem Start beendet.'))
            return
          }
          this.istBereit = true
          resolve()
        },
      })
    })
  }

  /** Bewertet eine Stellung mit fester Suchtiefe. */
  analysiere(fen: string, tiefe = 10): Promise<Analyseergebnis | null> {
    // Zwei Varianten: die zweite zeigt, wie viel der beste Zug besser ist.
    return this.suche(
      ['setoption name MultiPV value 2', 'position fen ' + fen, 'go depth ' + tiefe],
    )
  }

  /** Lässt die Engine einen Zug wählen. Spielstärke über "Skill Level" (0 bis 20). */
  engineZug(fen: string, spielstaerke: number, bedenkzeitMs: number): Promise<string | null> {
    return this.suche([
      'setoption name MultiPV value 1',
      'setoption name Skill Level value ' + Math.max(0, Math.min(20, Math.round(spielstaerke))),
      'position fen ' + fen,
      'go movetime ' + Math.max(50, Math.round(bedenkzeitMs)),
    ]).then((r) => r?.bestzug ?? null)
  }

  /** Setzt die Engine für eine neue Partie zurück. */
  neuePartie(): Promise<void> {
    return new Promise((resolve) => {
      this.einreihen({
        befehle: ['ucinewgame', 'isready'],
        ende: (z) => z === 'readyok',
        letzteInfo: null,
        zweiteInfo: null,
        fertig: () => resolve(),
      })
    })
  }

  /** Bricht alle laufenden und wartenden Suchen ab. Ihre Ergebnisse werden verworfen. */
  abbrechen(): void {
    const wartend = this.schlange
    this.schlange = []
    for (const a of wartend) a.fertig(null)
    if (this.aktuell) {
      const laufend = this.aktuell
      this.aktuell = null
      this.wartetAufStopp = true
      this.worker.postMessage('stop')
      laufend.fertig(null)
    }
  }

  beenden(): void {
    this.abbrechen()
    this.worker.terminate()
  }

  private suche(befehle: string[]): Promise<Analyseergebnis | null> {
    return new Promise((resolve) => {
      if (this.fehler) {
        resolve(null)
        return
      }
      this.einreihen({
        befehle,
        ende: (z) => z.startsWith('bestmove'),
        letzteInfo: null,
        zweiteInfo: null,
        fertig: (ergebnis) => resolve(ergebnis),
      })
    })
  }

  private einreihen(auftrag: Auftrag): void {
    this.schlange.push(auftrag)
    this.naechster()
  }

  private naechster(): void {
    if (this.aktuell || this.wartetAufStopp || this.fehler) return
    const auftrag = this.schlange.shift()
    if (!auftrag) return
    this.aktuell = auftrag
    for (const b of auftrag.befehle) this.worker.postMessage(b)
  }

  private verarbeite(zeile: string): void {
    if (this.wartetAufStopp) {
      if (zeile.startsWith('bestmove')) {
        this.wartetAufStopp = false
        this.naechster()
      }
      return
    }
    const auftrag = this.aktuell
    if (!auftrag) return

    const info = leseInfo(zeile)
    if (info && info.mehrfachNr === 2) {
      if (!auftrag.zweiteInfo || info.tiefe >= auftrag.zweiteInfo.tiefe) auftrag.zweiteInfo = info
    } else if (info && (!auftrag.letzteInfo || info.tiefe >= auftrag.letzteInfo.tiefe)) {
      auftrag.letzteInfo = info
    }

    if (auftrag.ende(zeile)) {
      this.aktuell = null
      auftrag.fertig({
        bestzug: leseBestmove(zeile),
        info: auftrag.letzteInfo,
        zweit: auftrag.zweiteInfo,
      })
      this.naechster()
    }
  }

  private leere(): void {
    const alle = [...this.schlange, ...(this.aktuell ? [this.aktuell] : [])]
    this.schlange = []
    this.aktuell = null
    for (const a of alle) a.fertig(null)
  }
}
