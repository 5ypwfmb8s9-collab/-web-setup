// Themen der Aufgaben mit deutschen Namen und Erklärungen.

export type Thema =
  | 'mix' | 'eigen' | 'opening' | 'middlegame' | 'endgame'
  | 'fork' | 'pin' | 'skewer' | 'discoveredAttack' | 'discoveredCheck' | 'doubleCheck' | 'hangingPiece' | 'trappedPiece'
  | 'deflection' | 'attraction' | 'capturingDefender' | 'sacrifice' | 'quietMove' | 'intermezzo' | 'defensiveMove'
  | 'xRayAttack' | 'interference' | 'clearance' | 'zugzwang'
  | 'attackingF2F7' | 'kingsideAttack' | 'exposedKing'
  | 'mateIn1' | 'mateIn2' | 'mateIn3' | 'mateIn4'
  | 'backRankMate' | 'smotheredMate' | 'operaMate' | 'pillsburysMate' | 'anastasiaMate' | 'arabianMate' | 'epauletteMate' | 'bodenMate'
  | 'promotion' | 'advancedPawn' | 'enPassant'
  | 'pawnEndgame' | 'rookEndgame' | 'queenEndgame' | 'bishopEndgame' | 'knightEndgame'

export const THEMEN: Record<Thema, { name: string; text: string }> = {
  mix: { name: 'Bunt gemischt', text: 'Von allem etwas. Du weißt vorher nicht, welches Motiv kommt, wie in einer echten Partie.' },
  eigen: { name: 'Frisch aus echten Partien', text: 'Zentrum hat sie selbst in Partien gefunden, Stockfish hat jede Lösung geprüft.' },
  opening: { name: 'Eröffnung', text: 'Taktik in den ersten Zügen, wenn noch nicht alle Figuren entwickelt sind.' },
  middlegame: { name: 'Mittelspiel', text: 'Alle Figuren sind im Spiel. Hier fallen die meisten Entscheidungen.' },
  endgame: { name: 'Endspiel', text: 'Wenige Figuren, aber jeder Zug zählt.' },
  fork: { name: 'Gabel', text: 'Eine Figur greift zwei oder mehr gegnerische Figuren auf einmal an.' },
  pin: { name: 'Fesselung', text: 'Eine Figur kann nicht ziehen, ohne eine wertvollere dahinter preiszugeben.' },
  skewer: { name: 'Spieß', text: 'Die wertvolle Figur steht vorn und muss weichen. Dahinter steht die Beute.' },
  discoveredAttack: { name: 'Abzugsangriff', text: 'Eine Figur zieht weg und gibt die Linie für eine andere frei.' },
  discoveredCheck: { name: 'Abzugsschach', text: 'Eine Figur zieht weg, und die Figur dahinter gibt Schach.' },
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
  xRayAttack: { name: 'Röntgenangriff', text: 'Eine Figur wirkt durch eine gegnerische hindurch auf das Feld dahinter.' },
  interference: { name: 'Unterbrechung', text: 'Stell eine Figur zwischen zwei gegnerische. Dann deckt die eine die andere nicht mehr.' },
  clearance: { name: 'Räumung', text: 'Mach ein Feld oder eine Linie für deine nächste Figur frei, am besten mit einer Drohung.' },
  zugzwang: { name: 'Zugzwang', text: 'Der Gegner muss ziehen, und jeder Zug verschlechtert seine Lage.' },
  attackingF2F7: { name: 'Angriff auf f7 und f2', text: 'Diese Bauern deckt am Anfang nur der König. Hier brichst du durch.' },
  kingsideAttack: { name: 'Angriff am Königsflügel', text: 'Der Gegner hat kurz rochiert, und du greifst ihn dort an.' },
  exposedKing: { name: 'Offener König', text: 'Um den König stehen kaum noch Verteidiger. Das nutzt du aus.' },
  mateIn1: { name: 'Matt in 1', text: 'Ein Zug, und die Partie ist vorbei.' },
  mateIn2: { name: 'Matt in 2', text: 'Setz in zwei Zügen matt, egal was der Gegner antwortet.' },
  mateIn3: { name: 'Matt in 3', text: 'Rechne drei eigene Züge weit bis zum Matt.' },
  mateIn4: { name: 'Matt in 4', text: 'Vier eigene Züge bis zum Matt. Das ist etwas für Geübte.' },
  backRankMate: { name: 'Grundreihenmatt', text: 'Der König ist hinter seinen eigenen Bauern eingesperrt.' },
  smotheredMate: { name: 'Ersticktes Matt', text: 'Ein Springer setzt matt, weil die eigenen Figuren den König einmauern.' },
  operaMate: { name: 'Opernmatt', text: 'Ein Turm setzt auf der Grundreihe matt, und ein Läufer deckt ihn.' },
  pillsburysMate: { name: 'Pillsbury-Matt', text: 'Ein Turm setzt matt, und ein Läufer nimmt dem König die Fluchtfelder.' },
  anastasiaMate: { name: 'Anastasia-Matt', text: 'Springer und Turm fangen den König am Brettrand. Eine eigene Figur versperrt ihm den Weg.' },
  arabianMate: { name: 'Arabisches Matt', text: 'Turm und Springer setzen den König in der Ecke matt.' },
  epauletteMate: { name: 'Epaulettenmatt', text: 'Links und rechts vom König stehen eigene Figuren. Er kann nicht zur Seite.' },
  bodenMate: { name: 'Boden-Matt', text: 'Zwei Läufer setzen auf gekreuzten Diagonalen matt.' },
  promotion: { name: 'Umwandlung', text: 'Bring einen Bauern auf die letzte Reihe oder drohe damit.' },
  advancedPawn: { name: 'Vorgerückter Bauer', text: 'Ein Bauer kurz vor dem Ziel entscheidet die Partie.' },
  enPassant: { name: 'En passant', text: 'Der Bauer schlägt im Vorbeigehen. Diese Regel übersieht man leicht.' },
  pawnEndgame: { name: 'Bauernendspiel', text: 'Nur Könige und Bauern. Oft entscheidet ein einziger Zug.' },
  rookEndgame: { name: 'Turmendspiel', text: 'Nur Türme und Bauern. Kein Endspiel kommt häufiger vor.' },
  queenEndgame: { name: 'Damenendspiel', text: 'Nur Damen und Bauern. Achte auf Schachs und auf Patt.' },
  bishopEndgame: { name: 'Läuferendspiel', text: 'Nur Läufer und Bauern. Die Farbe der Felder entscheidet mit.' },
  knightEndgame: { name: 'Springerendspiel', text: 'Nur Springer und Bauern. Überall drohen Gabeln.' },
}

export const THEMEN_GRUPPEN: { titel: string; themen: Thema[] }[] = [
  { titel: 'Spielphasen', themen: ['opening', 'middlegame', 'endgame'] },
  {
    titel: 'Motive',
    themen: [
      'fork', 'pin', 'skewer', 'hangingPiece', 'trappedPiece', 'discoveredAttack', 'discoveredCheck', 'doubleCheck', 'deflection', 'attraction', 'capturingDefender',
      'sacrifice', 'defensiveMove', 'intermezzo', 'quietMove', 'clearance', 'interference', 'xRayAttack', 'zugzwang',
    ],
  },
  { titel: 'Angriff auf den König', themen: ['attackingF2F7', 'exposedKing', 'kingsideAttack'] },
  { titel: 'Matt', themen: ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4'] },
  { titel: 'Mattbilder', themen: ['backRankMate', 'smotheredMate', 'operaMate', 'pillsburysMate', 'epauletteMate', 'arabianMate', 'anastasiaMate', 'bodenMate'] },
  { titel: 'Bauern', themen: ['promotion', 'advancedPawn', 'enPassant'] },
  { titel: 'Endspiele', themen: ['pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame'] },
]

/** Womit man anfängt: erst einzügige Motive, die in jeder Anfängerpartie vorkommen, dann die schwereren. */
export const LERNFOLGE: Thema[] = [
  'mateIn1', 'hangingPiece', 'fork', 'pin', 'mateIn2', 'backRankMate', 'attackingF2F7', 'skewer', 'discoveredAttack', 'trappedPiece', 'promotion',
  'discoveredCheck', 'operaMate', 'defensiveMove', 'capturingDefender', 'deflection', 'exposedKing', 'opening', 'pawnEndgame', 'endgame', 'middlegame',
  'doubleCheck', 'attraction', 'sacrifice', 'kingsideAttack', 'smotheredMate', 'pillsburysMate', 'rookEndgame', 'advancedPawn', 'enPassant', 'mateIn3',
  'epauletteMate', 'arabianMate', 'anastasiaMate', 'bodenMate', 'intermezzo', 'clearance', 'quietMove', 'interference', 'xRayAttack',
  'queenEndgame', 'bishopEndgame', 'knightEndgame', 'zugzwang', 'mateIn4',
]

/** Was am meisten über die Idee verrät, steht vorn: „Ersticktes Matt“ sagt mehr als „Matt in 1“, und „Gabel“ mehr als „Opfer“. */
const RANG: Thema[] = [
  'smotheredMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'epauletteMate', 'operaMate', 'pillsburysMate', 'backRankMate',
  'zugzwang', 'enPassant', 'interference', 'intermezzo', 'trappedPiece', 'skewer', 'doubleCheck', 'fork', 'pin', 'discoveredCheck', 'discoveredAttack', 'xRayAttack',
  'capturingDefender', 'deflection', 'hangingPiece', 'attraction', 'clearance', 'quietMove', 'promotion', 'defensiveMove', 'attackingF2F7',
  'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'advancedPawn', 'sacrifice', 'exposedKing', 'kingsideAttack',
]
/** Endspielarten und Phasen sagen nur, wo man ist. Sie zählen erst, wenn sonst nichts dasteht. */
const PHASEN: Thema[] = ['pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame', 'opening', 'endgame', 'middlegame']

/** Die Motive einer Aufgabe, das wichtigste zuerst. */
export function motive(themen: Thema[]): Thema[] {
  const echte = RANG.filter((t) => themen.includes(t))
  return echte.length > 0 ? echte : PHASEN.filter((t) => themen.includes(t))
}

export function istThema(t: string): t is Thema {
  return Object.hasOwn(THEMEN, t)
}
