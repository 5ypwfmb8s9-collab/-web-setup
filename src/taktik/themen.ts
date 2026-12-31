// Themen der Aufgaben mit deutschen Namen und Erklärungen.

export type Thema =
  | 'mix' | 'matt' | 'angriff' | 'eigen' | 'opening' | 'middlegame' | 'endgame'
  | 'fork' | 'pin' | 'skewer' | 'discoveredAttack' | 'discoveredCheck' | 'doubleCheck' | 'hangingPiece' | 'trappedPiece'
  | 'deflection' | 'attraction' | 'capturingDefender' | 'sacrifice' | 'quietMove' | 'intermezzo' | 'defensiveMove'
  | 'xRayAttack' | 'interference' | 'clearance' | 'zugzwang'
  | 'attackingF2F7' | 'kingsideAttack' | 'exposedKing'
  | 'mateIn1' | 'mateIn2' | 'mateIn3' | 'mateIn4' | 'mateIn5'
  | 'backRankMate' | 'smotheredMate' | 'operaMate' | 'pillsburysMate' | 'anastasiaMate' | 'arabianMate' | 'epauletteMate' | 'bodenMate'
  | 'hookMate' | 'cornerMate' | 'triangleMate' | 'swallowstailMate' | 'dovetailMate' | 'morphysMate' | 'blindSwineMate' | 'killBoxMate' | 'doubleBishopMate' | 'vukovicMate' | 'balestraMate'
  | 'promotion' | 'advancedPawn' | 'enPassant'
  | 'pawnEndgame' | 'rookEndgame' | 'queenEndgame' | 'bishopEndgame' | 'knightEndgame'

export const THEMEN: Record<Thema, { name: string; text: string }> = {
  mix: { name: 'Gemischte Aufgaben', text: 'Welches Motiv kommt, erkennst du selbst' },
  matt: { name: 'Matt gemischt', text: 'Alle Mattbilder und Matt in 1 bis 5' },
  angriff: { name: 'Matt vorbereiten', text: 'Figuren heranholen, drohen, matt setzen' },
  eigen: { name: 'Von Stockfish entdeckt', text: 'Diese Aufgaben hat Stockfish in echten Partien gefunden.' },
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
  mateIn5: { name: 'Matt in 5 oder mehr', text: 'Mindestens fünf eigene Züge bis zum Matt. Hier zählt genaues Rechnen.' },
  backRankMate: { name: 'Grundreihenmatt', text: 'Turm oder Dame setzen auf der Grundreihe matt. Vor dem König stehen eigene Figuren im Weg.' },
  smotheredMate: { name: 'Ersticktes Matt', text: 'Ein Springer setzt matt, weil die eigenen Figuren den König einmauern.' },
  operaMate: { name: 'Opernmatt', text: 'Ein Turm setzt direkt neben dem König matt, und ein Läufer deckt ihn.' },
  pillsburysMate: { name: 'Pillsbury-Matt', text: 'Ein Turm setzt matt, und ein Läufer nimmt dem König die Fluchtfelder.' },
  anastasiaMate: { name: 'Anastasia-Matt', text: 'Turm oder Dame setzen am Brettrand matt. Ein Springer nimmt dem König Felder, und eine eigene Figur steht ihm im Weg.' },
  arabianMate: { name: 'Arabisches Matt', text: 'Turm und Springer setzen den König in der Ecke matt.' },
  epauletteMate: { name: 'Epaulettenmatt', text: 'Links und rechts vom König stehen eigene Figuren. Er kann nicht zur Seite.' },
  bodenMate: { name: 'Boden-Matt', text: 'Zwei Läufer setzen auf gekreuzten Diagonalen matt.' },
  hookMate: { name: 'Hakenmatt', text: 'Ein Turm setzt matt. Ein Springer deckt ihn, und ein Bauer deckt den Springer.' },
  cornerMate: { name: 'Eckmatt', text: 'Ein Springer setzt den König in der Ecke matt. Turm oder Dame sperren ihn dort ein.' },
  triangleMate: { name: 'Dreiecksmatt', text: 'Dame und Turm stehen direkt neben dem König und bilden mit ihm ein Dreieck.' },
  swallowstailMate: { name: 'Schwalbenschwanz-Matt', text: 'Die gedeckte Dame steht direkt neben dem König. Schräg hinter ihm versperren eigene Figuren den Weg.' },
  dovetailMate: { name: 'Cozio-Matt', text: 'Die gedeckte Dame steht schräg neben dem König. Auf den zwei Feldern, die sie nicht angreift, stehen eigene Figuren.' },
  morphysMate: { name: 'Morphy-Matt', text: 'Ein Läufer setzt matt, und ein Turm nimmt dem König die Fluchtfelder.' },
  blindSwineMate: { name: 'Blinde-Schweine-Matt', text: 'Zwei Türme auf der vorletzten Reihe setzen matt.' },
  killBoxMate: { name: 'Kastenmatt', text: 'Ein Turm setzt direkt neben dem König matt. Die Dame deckt ihn und nimmt dem König die Fluchtfelder.' },
  doubleBishopMate: { name: 'Läuferpaar-Matt', text: 'Zwei Läufer setzen auf benachbarten Diagonalen matt.' },
  vukovicMate: { name: 'Vuković-Matt', text: 'Ein gedeckter Turm setzt am Brettrand matt, und ein Springer nimmt dem König die Fluchtfelder.' },
  balestraMate: { name: 'Balestra-Matt', text: 'Ein Läufer setzt matt, und die Dame nimmt dem König die Fluchtfelder.' },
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
  'smotheredMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'doubleBishopMate', 'balestraMate', 'hookMate', 'vukovicMate', 'cornerMate', 'morphysMate', 'blindSwineMate',
  'killBoxMate', 'triangleMate', 'swallowstailMate', 'dovetailMate', 'epauletteMate', 'operaMate', 'pillsburysMate', 'backRankMate',
  'zugzwang', 'enPassant', 'interference', 'intermezzo', 'trappedPiece', 'skewer', 'doubleCheck', 'fork', 'pin', 'discoveredCheck', 'discoveredAttack', 'xRayAttack',
  'capturingDefender', 'deflection', 'hangingPiece', 'attraction', 'clearance', 'quietMove', 'promotion', 'defensiveMove', 'attackingF2F7',
  'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'advancedPawn', 'sacrifice', 'exposedKing', 'kingsideAttack',
]
/** Endspielarten und Phasen sagen nur, wo man ist. Sie zählen erst, wenn sonst nichts dasteht. */
const PHASEN: Thema[] = ['pawnEndgame', 'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame', 'opening', 'endgame', 'middlegame']

/** Die Motive einer Aufgabe, das wichtigste zuerst. */
export function motive(themen: Thema[]): Thema[] {
  const echte = RANG.filter((t) => themen.includes(t))
  return echte.length > 0 ? echte : PHASEN.filter((t) => themen.includes(t))
}

/** „Matt gemischt“, „Matt in 2“, „Grundreihenmatt“ und die anderen. */
export function istMattThema(t: string): boolean {
  return t === 'matt' || t.startsWith('mateIn') || t.endsWith('Mate')
}

export function istThema(t: string): t is Thema {
  return Object.hasOwn(THEMEN, t)
}
