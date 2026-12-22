// Taktik-Aufgaben. Die Daten stammen aus der Lichess-Puzzle-Datenbank (CC0).
// Der Gegner zieht den ersten Zug der Liste, danach ist der Spieler am Zug.
import { Chess } from 'chess.js'
import puzzleDaten from './puzzles.json'

export type Thema = 'fork' | 'pin' | 'skewer' | 'discoveredAttack' | 'mateIn1' | 'mateIn2'
export type Stufe = 'leicht' | 'mittel' | 'schwer'

export interface Raetsel {
  id: string
  fen: string
  moves: string[]
  rating: number
  themes: Thema[]
}

export const THEMA_TEXT: Record<Thema, { name: string; erklaerung: string }> = {
  fork: { name: 'Gabel', erklaerung: 'Eine Figur greift zwei gegnerische Figuren gleichzeitig an.' },
  pin: { name: 'Fesselung', erklaerung: 'Eine Figur darf nicht ziehen, weil dahinter etwas Wichtigeres steht.' },
  skewer: { name: 'Spieß', erklaerung: 'Eine wertvolle Figur wird angegriffen, muss weichen, und die Figur dahinter fällt.' },
  discoveredAttack: { name: 'Abzug', erklaerung: 'Eine Figur zieht weg und gibt einer anderen Figur die Linie frei.' },
  mateIn1: { name: 'Matt in 1', erklaerung: 'Ein Zug genügt für Schachmatt.' },
  mateIn2: { name: 'Matt in 2', erklaerung: 'Zwei eigene Züge führen zum Schachmatt.' },
}

export const RAETSEL: Raetsel[] = puzzleDaten as Raetsel[]

export function stufeZuWertung(wertung: number): Stufe {
  if (wertung < 1200) return 'leicht'
  if (wertung < 1600) return 'mittel'
  return 'schwer'
}

/** Stellung nach dem ersten Zug des Gegners, an dem der Spieler beginnt. */
export function startStellung(r: Raetsel): { spiel: Chess; loesung: string[] } {
  const spiel = new Chess(r.fen)
  const [erster, ...rest] = r.moves
  spiel.move({ from: erster.slice(0, 2), to: erster.slice(2, 4), promotion: erster[4] } as never)
  return { spiel, loesung: rest }
}

/** Ein Zug in UCI-Schreibweise auf einer Stellung. Gibt null zurück, wenn er illegal ist. */
export function zugUci(spiel: Chess, uci: string) {
  try {
    return spiel.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] } as never)
  } catch {
    return null
  }
}

export interface Fortschritt {
  stufe: Stufe
  /** Aufeinanderfolgende richtige Aufgaben. */
  serie: number
  /** Aufeinanderfolgende falsche Aufgaben. */
  fehlerSerie: number
}

export const START_FORTSCHRITT: Fortschritt = { stufe: 'leicht', serie: 0, fehlerSerie: 0 }

const STUFEN_ORDNUNG: Stufe[] = ['leicht', 'mittel', 'schwer']

/** Drei richtige in Folge steigern die Stufe, zwei falsche senken sie. */
export function nachAufgabe(f: Fortschritt, richtig: boolean): Fortschritt {
  const index = STUFEN_ORDNUNG.indexOf(f.stufe)
  if (richtig) {
    const serie = f.serie + 1
    if (serie >= 3 && index < STUFEN_ORDNUNG.length - 1) {
      return { stufe: STUFEN_ORDNUNG[index + 1], serie: 0, fehlerSerie: 0 }
    }
    return { ...f, serie, fehlerSerie: 0 }
  }
  const fehlerSerie = f.fehlerSerie + 1
  if (fehlerSerie >= 2 && index > 0) {
    return { stufe: STUFEN_ORDNUNG[index - 1], serie: 0, fehlerSerie: 0 }
  }
  return { ...f, serie: 0, fehlerSerie }
}

/** Wählt eine Aufgabe der Stufe, möglichst eine, die noch nicht gelöst wurde. */
export function waehleRaetsel(
  stufe: Stufe,
  gesehen: Set<string>,
  thema?: Thema,
  zufall: () => number = Math.random,
): Raetsel | undefined {
  const passend = RAETSEL.filter(
    (r) => stufeZuWertung(r.rating) === stufe && (!thema || r.themes.includes(thema)),
  )
  const neu = passend.filter((r) => !gesehen.has(r.id))
  const liste = neu.length > 0 ? neu : passend
  if (liste.length === 0) return undefined
  return liste[Math.floor(zufall() * liste.length)]
}
