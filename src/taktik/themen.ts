// Themen der Aufgaben mit deutschen Namen und Erklärungen.

export type Thema =
  | 'mix' | 'opening' | 'middlegame' | 'endgame'
  | 'fork' | 'pin' | 'skewer' | 'discoveredAttack' | 'doubleCheck' | 'hangingPiece' | 'trappedPiece'
  | 'deflection' | 'attraction' | 'capturingDefender' | 'sacrifice' | 'quietMove' | 'intermezzo' | 'defensiveMove'
  | 'mateIn1' | 'mateIn2' | 'mateIn3' | 'backRankMate' | 'smotheredMate'
  | 'promotion' | 'advancedPawn' | 'enPassant'

export const THEMEN: Record<Thema, { name: string; text: string }> = {
  mix: { name: 'Bunt gemischt', text: 'Von allem etwas. Du weißt vorher nicht, welches Motiv kommt, wie in einer echten Partie.' },
  opening: { name: 'Eröffnung', text: 'Taktik in den ersten Zügen, wenn noch nicht alle Figuren entwickelt sind.' },
  middlegame: { name: 'Mittelspiel', text: 'Alle Figuren sind im Spiel. Hier fallen die meisten Entscheidungen.' },
  endgame: { name: 'Endspiel', text: 'Wenige Figuren, aber jeder Zug zählt.' },
  fork: { name: 'Gabel', text: 'Eine Figur greift zwei oder mehr gegnerische Figuren auf einmal an.' },
  pin: { name: 'Fesselung', text: 'Eine Figur kann nicht ziehen, ohne eine wertvollere dahinter preiszugeben.' },
  skewer: { name: 'Spieß', text: 'Die wertvolle Figur steht vorn und muss weichen. Dahinter steht die Beute.' },
  discoveredAttack: { name: 'Abzugsangriff', text: 'Eine Figur zieht weg und gibt die Linie für eine andere frei.' },
  doubleCheck: { name: 'Doppelschach', text: 'Zwei Figuren geben gleichzeitig Schach. Da hilft nur ein Königszug.' },
  hangingPiece: { name: 'Hängende Figur', text: 'Eine gegnerische Figur ist nicht oder zu wenig gedeckt. Hol sie dir.' },
  trappedPiece: { name: 'Gefangene Figur', text: 'Eine Figur hat kein sicheres Feld mehr und geht verloren.' },
  deflection: { name: 'Ablenkung', text: 'Lock einen Verteidiger von seiner Aufgabe weg.' },
  attraction: { name: 'Hinlenkung', text: 'Zwing eine Figur auf ein Feld, auf dem sie dem Gegner schadet.' },
  capturingDefender: { name: 'Verteidiger beseitigen', text: 'Schlag die Figur, die alles zusammenhält.' },
  sacrifice: { name: 'Opfer', text: 'Gib Material her und bekomm mehr zurück.' },
  quietMove: { name: 'Stiller Zug', text: 'Kein Schach, kein Schlagen und trotzdem nicht zu parieren.' },
  intermezzo: { name: 'Zwischenzug', text: 'Statt sofort zurückzuschlagen kommt erst eine Drohung.' },
  defensiveMove: { name: 'Verteidigung', text: 'Finde den einen Zug, der deine Stellung zusammenhält.' },
  mateIn1: { name: 'Matt in 1', text: 'Ein Zug, und die Partie ist vorbei.' },
  mateIn2: { name: 'Matt in 2', text: 'Setz in zwei Zügen matt, egal was der Gegner antwortet.' },
  mateIn3: { name: 'Matt in 3', text: 'Rechne drei eigene Züge weit bis zum Matt.' },
  backRankMate: { name: 'Grundreihenmatt', text: 'Der König ist hinter seinen eigenen Bauern eingesperrt.' },
  smotheredMate: { name: 'Ersticktes Matt', text: 'Ein Springer setzt matt, weil die eigenen Figuren den König einmauern.' },
  promotion: { name: 'Umwandlung', text: 'Bring einen Bauern auf die letzte Reihe oder drohe damit.' },
  advancedPawn: { name: 'Vorgerückter Bauer', text: 'Ein Bauer kurz vor dem Ziel entscheidet die Partie.' },
  enPassant: { name: 'En passant', text: 'Der Bauer schlägt im Vorbeigehen. Diese Regel übersieht man leicht.' },
}

export const THEMEN_GRUPPEN: { titel: string; themen: Thema[] }[] = [
  { titel: 'Spielphasen', themen: ['opening', 'middlegame', 'endgame'] },
  {
    titel: 'Motive',
    themen: ['fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece', 'trappedPiece', 'deflection', 'attraction', 'capturingDefender', 'sacrifice', 'quietMove', 'intermezzo', 'defensiveMove'],
  },
  { titel: 'Matt', themen: ['mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate'] },
  { titel: 'Bauern', themen: ['promotion', 'advancedPawn', 'enPassant'] },
]

/** Womit man anfängt: erst einzügige Motive, die in jeder Anfängerpartie vorkommen, dann die schwereren. */
export const LERNFOLGE: Thema[] = [
  'mateIn1', 'hangingPiece', 'fork', 'pin', 'mateIn2', 'backRankMate', 'skewer', 'discoveredAttack', 'trappedPiece', 'promotion',
  'defensiveMove', 'capturingDefender', 'deflection', 'opening', 'endgame', 'middlegame', 'doubleCheck', 'attraction', 'sacrifice',
  'smotheredMate', 'advancedPawn', 'enPassant', 'mateIn3', 'intermezzo', 'quietMove',
]

/** Phasen und Sammelbegriffe sagen wenig über die Idee. Das eigentliche Motiv steht vorn. */
const ALLGEMEIN = new Set<Thema>(['mix', 'opening', 'middlegame', 'endgame'])

export function motive(themen: Thema[]): Thema[] {
  const echte = themen.filter((t) => !ALLGEMEIN.has(t))
  return echte.length > 0 ? echte : themen
}

export function istThema(t: string): t is Thema {
  return Object.hasOwn(THEMEN, t)
}
