// Die 21 Lektionen. Jede Aufgabe hat eine Stellung, akzeptierte Lösungen in UCI-Notation
// und optional Fehlzüge mit Erklärung. Die Tests prüfen alle Züge und Bilder gegen chess.js.
import type { Square } from 'chess.js'
import type { Pfeil } from '../brett/Brett'

export type Kapitel = 'Grundlagen' | 'Regeln' | 'Figuren und Zentrum' | 'Taktik' | 'Strategie'

export interface Aufgabe {
  anweisung: string
  fen: string
  /** Akzeptierte Lösungen in UCI, z. B. "e4d5" oder "a7a8q" für Umwandlung. */
  loesungen: string[]
  /** Erklärung nach richtiger Lösung. */
  erklaerung: string
  /** Hinweis, den man auf Wunsch anzeigen kann. */
  hinweis: string
  /** Was nach dem Zug gelten muss: Matt, Schach oder Patt (bei Fehlzügen). */
  erwartet?: 'matt' | 'schach'
  falsch?: { zug: string; text: string; erwartet?: 'patt' }[]
  /** Unter dieser Nummer ist die Aufgabe gespeichert, wenn sie später dazukam und nicht hinten steht. */
  nr?: number
  /** Kam erst später dazu. Wer die Lektion vorher ganz gelöst hatte, behält sein erreichtes Ziel. */
  nachtrag?: true
}

/** Das Brett zum Text einer Lektion. */
export interface Bild {
  fen: string
  /** Was zu sehen ist. */
  text: string
  /** Von dieser Figur markiert das Brett alle erlaubten Felder. */
  figur?: Square
  felder?: Square[]
  pfeile?: Pfeil[]
}

/** Eine echte Partie, Schritt für Schritt: So kamen die Figuren in ihre gute Stellung. */
export interface Weg {
  /** Kennung der Partie auf Lichess. */
  partie: string
  titel: string
  /** Die Stellung vor dem ersten Schritt und was dort zu sehen ist. */
  fen: string
  text: string
  schritte: { titel: string; zuege: string[]; text: string; felder?: Square[]; pfeile?: Pfeil[] }[]
  /** Vor dem letzten Zug helfen die fünf Fragen. `antwort` ist laut Stockfish der stärkste Zug des Gegners danach. */
  gewinn: number
  antwort: string
}

export interface Lektion {
  id: number
  kapitel: Kapitel
  titel: string
  text: string[]
  bild: Bild
  weg?: Weg
  aufgaben: Aufgabe[]
  /** Hier geht es nach der letzten Aufgabe weiter. */
  danach?: { text: string; ziel: string }
}

/** Unter diesem Namen ist eine gelöste Aufgabe gespeichert. Er bleibt gleich, wenn später eine neue dazwischenkommt. */
export const kennungVon = (l: Lektion, i: number) => `${l.id}:${l.aufgaben[i].nr ?? i}`

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export const LEKTIONEN: Lektion[] = [
  {
    id: 1,
    kapitel: 'Grundlagen',
    titel: 'Das Brett und die Felder',
    text: [
      'Das Brett hat 64 Felder in acht Reihen und acht Linien. Jedes Feld hat einen Namen: ein Buchstabe von a bis h für die Linie und eine Zahl von 1 bis 8 für die Reihe.',
      'Weiß beginnt unten. Die Felder a1 und h8 sind dunkel, a8 und h1 sind hell.',
    ],
    bild: {
      fen: '4k3/8/8/8/4P3/8/8/4K3 w - - 0 1',
      text: 'Der Bauer steht auf e4. Dort kreuzen sich die Linie e und die Reihe 4.',
      felder: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'a4', 'b4', 'c4', 'd4', 'f4', 'g4', 'h4'],
    },
    aufgaben: [
      {
        anweisung: 'Ziehe den weißen Turm auf das Feld a5.',
        fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
        loesungen: ['a1a5'],
        erklaerung: 'Der Turm zieht waagerecht oder senkrecht, so weit der Weg frei ist. Von a1 bis a5 ist der Weg frei.',
        hinweis: 'Der Turm steht auf a1. Das Ziel liegt auf der a-Linie, fünf Reihen höher.',
      },
    ],
  },
  {
    id: 2,
    kapitel: 'Grundlagen',
    titel: 'Der Bauer',
    text: [
      'Bauern ziehen ein Feld geradeaus nach vorn. Im Startzug dürfen sie auch zwei Felder ziehen.',
      'Sie schlagen nur schräg nach vorn. Rückwärts ziehen Bauern nie.',
    ],
    bild: {
      fen: '4k3/8/8/3p1p2/4P3/8/P7/4K3 w - - 0 1',
      text: 'Der Bauer auf e4 darf nach e5 ziehen oder schräg auf d5 und f5 schlagen. Der auf a2 steht noch am Start und darf gleich bis a4.',
      pfeile: [{ von: 'e4', nach: 'd5', farbe: 'gruen' }, { von: 'e4', nach: 'f5', farbe: 'gruen' }, { von: 'e4', nach: 'e5', farbe: 'weg' }, { von: 'a2', nach: 'a4', farbe: 'weg' }],
    },
    aufgaben: [
      {
        anweisung: 'Schlage den schwarzen Bauern auf d5.',
        fen: '4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1',
        loesungen: ['e4d5'],
        erklaerung: 'Der weiße Bauer schlägt schräg nach vorn auf das Feld d5. Geradeaus schlagen darf er nicht.',
        hinweis: 'Der Bauer schlägt diagonal. Der schwarze Bauer steht schräg vor ihm.',
        falsch: [{ zug: 'e4e5', text: 'Bauern schlagen nicht geradeaus. Der Zug e5 ist erlaubt, schlägt aber nichts.' }],
      },
    ],
  },
  {
    id: 3,
    kapitel: 'Grundlagen',
    titel: 'Der Springer',
    text: [
      'Der Springer zieht in einem L: zwei Felder in eine Richtung und eins seitlich.',
      'Er ist die einzige Figur, die über andere Figuren springen darf.',
    ],
    bild: {
      fen: '4k3/8/8/8/3N4/8/8/4K3 w - - 0 1',
      text: 'Von d4 aus erreicht der Springer acht Felder. Alle liegen gleich weit entfernt.',
      figur: 'd4',
    },
    aufgaben: [
      {
        anweisung: 'Ziehe den Springer auf c3, d2 oder a3.',
        fen: '4k3/8/8/8/8/8/8/1N2K3 w - - 0 1',
        loesungen: ['b1c3', 'b1d2', 'b1a3'],
        erklaerung: 'Vom Feld b1 aus erreicht der Springer c3, d2 und a3. Jeder Zug hat die Form eines L.',
        hinweis: 'Zähle zwei Felder in eine Richtung und eins seitlich.',
      },
    ],
  },
  {
    id: 4,
    kapitel: 'Grundlagen',
    titel: 'Der Läufer',
    text: [
      'Läufer ziehen diagonal, so weit sie wollen, solange der Weg frei ist.',
      'Er wechselt nie die Feldfarbe: Ein Läufer auf dunklen Feldern bleibt die ganze Partie auf dunklen Feldern.',
    ],
    bild: {
      fen: '4k3/8/8/8/3B4/8/8/4K3 w - - 0 1',
      text: 'Von d4 aus erreicht der Läufer 13 Felder, und alle sind dunkel.',
      figur: 'd4',
    },
    aufgaben: [
      {
        anweisung: 'Ziehe den Läufer auf das Feld h6.',
        fen: '4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',
        loesungen: ['c1h6'],
        erklaerung: 'Die Diagonale von c1 nach h6 ist frei. Der Läufer bleibt auf seiner dunklen Farbe.',
        hinweis: 'Die Diagonale führt über d2, e3, f4 und g5.',
      },
    ],
  },
  {
    id: 5,
    kapitel: 'Grundlagen',
    titel: 'Der Turm und die Dame',
    text: [
      'Der Turm zieht waagerecht und senkrecht. Die Dame vereint Turm und Läufer: Sie zieht waagerecht, senkrecht und diagonal.',
      'Die Dame ist die stärkste Figur, deshalb muss man sie gut schützen.',
    ],
    bild: {
      fen: '4k3/8/8/8/3Q4/8/8/4K3 w - - 0 1',
      text: 'Von d4 aus erreicht die Dame 27 Felder. Ein Turm käme von dort nur auf 14.',
      figur: 'd4',
    },
    aufgaben: [
      {
        anweisung: 'Ziehe die Dame auf das Feld h5.',
        fen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1',
        loesungen: ['d1h5'],
        erklaerung: 'Die Dame zieht diagonal von d1 nach h5. Die Felder e2, f3 und g4 sind frei.',
        hinweis: 'Die Dame zieht diagonal, und der Weg über e2, f3 und g4 ist frei.',
      },
    ],
  },
  {
    id: 6,
    kapitel: 'Grundlagen',
    titel: 'Der König und Schach',
    text: [
      'Der König zieht ein Feld in jede Richtung. Auf ein angegriffenes Feld darf er nie.',
      'Ist der König angegriffen, steht er im Schach. Das muss der nächste Zug beenden.',
    ],
    bild: {
      fen: 'R3k3/8/8/8/8/8/8/4K3 b - - 0 1',
      text: 'Der Turm auf a8 gibt Schach. Der König muss die Reihe verlassen: nach d7, e7 oder f7.',
      figur: 'e8',
      pfeile: [{ von: 'a8', nach: 'e8', farbe: 'rot' }],
    },
    aufgaben: [
      {
        anweisung: 'Ziehe den König auf das Feld e2.',
        fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1',
        loesungen: ['e1e2'],
        erklaerung: 'Der König zieht ein Feld nach oben. Dort greift ihn niemand an.',
        hinweis: 'Ein Feld senkrecht nach oben.',
      },
      {
        anweisung: 'Gib Schach: Ziehe den Turm auf a8.',
        fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
        loesungen: ['a1a8'],
        erklaerung: 'Der Turm steht auf der 8. Reihe, und zwischen a8 und e8 ist nichts. Schwarz steht im Schach.',
        hinweis: 'Der Turm zieht auf die oberste Reihe, dorthin wo der schwarze König steht.',
        erwartet: 'schach',
      },
    ],
  },
  {
    id: 7,
    kapitel: 'Regeln',
    titel: 'Schachmatt',
    text: [
      'Schachmatt ist, wenn der König im Schach steht und keinen Zug hat, der das Schach beendet.',
      'Ein typisches Muster: Der König steht auf der letzten Reihe, und die eigenen Bauern versperren die Fluchtfelder.',
    ],
    bild: {
      fen: 'R5k1/5ppp/8/8/8/8/8/6K1 b - - 0 1',
      text: 'Der Turm greift die ganze achte Reihe an, und die eigenen Bauern stehen dem König im Weg: matt.',
      pfeile: [{ von: 'a8', nach: 'g8', farbe: 'rot' }],
    },
    aufgaben: [
      {
        anweisung: 'Setze den schwarzen König matt. Ziehe den Turm auf d8.',
        fen: '6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1',
        loesungen: ['d1d8'],
        erklaerung: 'Der Turm auf d8 gibt Schach auf der 8. Reihe. Die Bauern auf f7, g7 und h7 verstellen dem König die Flucht.',
        hinweis: 'Der König steht auf g8. Der Turm muss auf die oberste Reihe.',
        erwartet: 'matt',
      },
    ],
  },
  {
    id: 8,
    kapitel: 'Regeln',
    titel: 'Patt: Der Gewinn kann verloren gehen',
    text: [
      'Patt liegt vor, wenn die Seite am Zug nicht im Schach steht, aber keinen erlaubten Zug hat. Dann endet die Partie remis.',
      'So ist schon manche gewonnene Partie nur remis ausgegangen. Prüf deshalb vor jedem Zug: Kann der Gegner danach noch ziehen?',
    ],
    bild: {
      fen: 'k7/2Q5/2K5/8/8/8/8/8 b - - 0 1',
      text: 'Schwarz ist am Zug und steht nicht im Schach. Auf a7, b7 und b8 darf der König nicht: patt, also Remis.',
      felder: ['a7', 'b7', 'b8'],
    },
    aufgaben: [
      {
        anweisung: 'Gewinne mit der Dame. Ziehe sie so, dass Schwarz matt steht.',
        fen: 'k7/8/2K5/8/8/8/8/1Q6 w - - 0 1',
        loesungen: ['b1b7'],
        erklaerung: 'Auf b7 gibt die Dame Schach, und der König auf c6 schützt sie. Die Fluchtfelder a7 und b8 sind beide angegriffen.',
        hinweis: 'Die Dame muss das Feld b7 erreichen, das direkt neben dem schwarzen König steht.',
        erwartet: 'matt',
        falsch: [
          {
            zug: 'b1b6',
            text: 'Patt! Schwarz steht nicht im Schach, hat aber keinen erlaubten Zug. Die Partie endet remis.',
            erwartet: 'patt',
          },
        ],
      },
    ],
  },
  {
    id: 9,
    kapitel: 'Regeln',
    titel: 'Rochade',
    text: [
      'Bei der Rochade zieht der König zwei Felder zum Turm, der Turm springt über den König auf das Feld daneben.',
      'Dafür müssen König und Turm noch nicht gezogen haben, die Felder dazwischen müssen frei sein, und der König darf nicht im Schach stehen oder über angegriffene Felder ziehen.',
    ],
    bild: {
      fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',
      text: 'Der König zieht nach g1 (kurze Rochade) oder nach c1 (lange Rochade). Der Turm landet daneben, auf f1 oder d1.',
      felder: ['f1', 'd1'],
      pfeile: [{ von: 'e1', nach: 'g1', farbe: 'gruen' }, { von: 'e1', nach: 'c1', farbe: 'gruen' }],
    },
    aufgaben: [
      {
        anweisung: 'Rochiere kurz: Der König zieht nach g1.',
        fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1',
        loesungen: ['e1g1'],
        erklaerung: 'Der König zieht zwei Felder nach g1, der Turm springt nach f1. Das ist die kurze Rochade.',
        hinweis: 'Der König zieht zwei Felder nach rechts. Die Rochade ist ein Zug, nicht zwei.',
        falsch: [{ zug: 'e1f1', text: 'Das ist ein normaler Königszug, aber keine Rochade. Die Rochade bewegt den König auf g1.' }],
      },
    ],
  },
  {
    id: 10,
    kapitel: 'Regeln',
    titel: 'Umwandlung des Bauern',
    text: [
      'Erreicht ein Bauer die letzte Reihe, wird er zu einer Figur deiner Wahl: Dame, Turm, Läufer oder Springer.',
      'Meist ist die Dame die beste Wahl, weil sie am stärksten ist.',
    ],
    bild: {
      fen: '8/4P3/8/8/8/8/k7/4K3 w - - 0 1',
      text: 'Der Bauer auf e7 braucht noch einen Schritt. Auf e8 wird er zur Dame.',
      pfeile: [{ von: 'e7', nach: 'e8', farbe: 'gruen' }],
    },
    aufgaben: [
      {
        anweisung: 'Wandle den Bauern auf a8 in eine Dame um.',
        fen: '8/P7/8/8/8/8/8/k1K5 w - - 0 1',
        loesungen: ['a7a8q'],
        erklaerung: 'Die Dame ist die stärkste Figur. Sie zieht sofort in alle Richtungen und hilft beim Matt.',
        hinweis: 'Der Bauer steht auf a7 und zieht auf die letzte Reihe. Die Wahl ist die Dame.',
        falsch: [{ zug: 'a7a8n', text: 'Der Springer ist erlaubt, hier aber schwächer als die Dame.' }],
      },
    ],
  },
  {
    id: 11,
    kapitel: 'Figuren und Zentrum',
    titel: 'Figurenwerte',
    text: [
      'Als Faustregel gelten: Bauer 1, Springer 3, Läufer 3, Turm 5, Dame 9. Der König ist unbezahlbar, weil er nie geschlagen werden darf.',
      'Ein Tausch ist gut, wenn du mehr Wert bekommst als du abgibst.',
    ],
    bild: {
      fen: '4k3/8/4p3/3r4/4B3/8/8/4K3 w - - 0 1',
      text: 'Der Läufer schlägt den Turm (5 Punkte), danach schlägt der Bauer den Läufer (3 Punkte). Ein guter Tausch für Weiß.',
      pfeile: [{ von: 'e4', nach: 'd5', farbe: 'gruen' }, { von: 'e6', nach: 'd5', farbe: 'rot' }],
    },
    aufgaben: [
      {
        anweisung: 'Schlage die schwarze Dame auf d5.',
        fen: '4k3/8/8/3q4/8/8/8/3R2K1 w - - 0 1',
        loesungen: ['d1d5'],
        erklaerung: 'Der Turm gewinnt die Dame mit dem Wert 9 und gibt nichts ab. Das ist ein großer Vorteil.',
        hinweis: 'Der Turm steht auf d1 und hat freie Bahn bis zur Dame auf d5.',
      },
    ],
  },
  {
    id: 12,
    kapitel: 'Figuren und Zentrum',
    titel: 'Das Zentrum',
    text: [
      'Die Mitte des Bretts sind die Felder d4, e4, d5 und e5. Figuren im Zentrum haben mehr Züge und können schneller auf beide Seiten wechseln.',
      'Bauern im Zentrum sind ein guter Start, weil sie Platz für deine Figuren schaffen.',
    ],
    bild: {
      fen: START,
      text: 'Die vier markierten Felder sind das Zentrum.',
      felder: ['d4', 'e4', 'd5', 'e5'],
    },
    aufgaben: [
      {
        anweisung: 'Ziehe einen Bauern auf ein Zentrumsfeld, d4 oder e4.',
        fen: '4k3/8/8/8/8/8/3PP3/4K3 w - - 0 1',
        loesungen: ['d2d4', 'e2e4'],
        erklaerung: 'Mit d4 oder e4 besetzt du ein Zentrumsfeld. Beide Bauern haben im Startzug den freien Weg.',
        hinweis: 'Der Bauer auf d2 oder e2 kann im ersten Zug zwei Felder ziehen.',
      },
    ],
  },
  {
    id: 13,
    kapitel: 'Figuren und Zentrum',
    titel: 'Entwicklung',
    text: [
      'Entwickeln heißt, die Figuren aus der Grundreihe auf gute Felder zu bringen, bevor man angreift.',
      'Springer und Läufer zuerst, die Dame später. Randbauern ziehen bringt in der Eröffnung meist nichts.',
    ],
    bild: {
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      text: 'Springer nach f3, Läufer nach c4: Zwei Figuren sind im Spiel, und der Weg zur kurzen Rochade ist frei.',
      pfeile: [{ von: 'g1', nach: 'f3', farbe: 'gruen' }, { von: 'f1', nach: 'c4', farbe: 'gruen' }],
    },
    aufgaben: [
      {
        anweisung: 'Entwickle einen Springer auf f3 oder c3.',
        fen: START,
        loesungen: ['g1f3', 'b1c3'],
        erklaerung: 'Springer auf f3 oder c3 stehen zentral und greifen das Zentrum an.',
        hinweis: 'Ein Springer aus der Grundreihe, auf ein Feld in der Mitte.',
        falsch: [{ zug: 'h2h3', text: 'Der Randbauer bringt dir keine Entwicklung. Entwickle lieber Springer und Läufer.' }],
      },
    ],
  },
  {
    id: 14,
    kapitel: 'Taktik',
    titel: 'Gabel',
    text: [
      'Bei einer Gabel greift eine Figur zwei gegnerische Figuren gleichzeitig an.',
      'Der Springer ist dafür besonders gut geeignet, weil seine Züge schwer zu sehen sind.',
    ],
    bild: {
      fen: '3q4/6k1/4N3/8/8/8/8/4K3 b - - 0 1',
      text: 'Der Springer auf e6 greift König und Dame zugleich an. Der König muss aus dem Schach, dann fällt die Dame.',
      pfeile: [{ von: 'e6', nach: 'g7', farbe: 'rot' }, { von: 'e6', nach: 'd8', farbe: 'rot' }],
    },
    aufgaben: [
      {
        anweisung: 'Springe auf c7 und gabele König und Turm.',
        fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
        loesungen: ['b5c7'],
        erklaerung: 'Der Springer auf c7 greift den König auf e8 an und den Turm auf a8. Schwarz kann nur den König retten.',
        hinweis: 'Der Springer springt von b5 auf das Feld c7.',
        erwartet: 'schach',
      },
    ],
  },
  {
    id: 15,
    kapitel: 'Taktik',
    titel: 'Fesselung',
    text: [
      'Eine Figur ist gefesselt, wenn hinter ihr der König oder eine wertvollere Figur steht. Zöge sie weg, wäre die dahinter angegriffen.',
      'Fesseln können Läufer, Turm und Dame, weil sie auf langen Linien wirken.',
    ],
    bild: {
      fen: '4k3/4n3/8/8/8/8/8/4R1K1 b - - 0 1',
      text: 'Der Turm auf e1 fesselt den Springer auf e7. Er darf nicht ziehen, sonst stünde der König im Schach.',
      pfeile: [{ von: 'e1', nach: 'e7', farbe: 'rot' }],
    },
    aufgaben: [
      {
        anweisung: 'Fessle den schwarzen Springer auf c6 an den König auf e8.',
        fen: '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1',
        loesungen: ['f1b5'],
        erklaerung: 'Der Läufer auf b5 steht auf der Diagonale b5, c6, d7, e8. Der Springer auf c6 kann nicht ziehen, ohne dass der König angegriffen wird.',
        hinweis: 'Die Diagonale vom König e8 führt über d7 und c6 nach b5.',
        falsch: [{ zug: 'f1a6', text: 'Auf a6 fesselt der Läufer nichts. Die Diagonale zum König führt über b5.' }],
      },
    ],
  },
  {
    id: 16,
    kapitel: 'Taktik',
    titel: 'Abzugsschach',
    text: [
      'Beim Abzugsschach zieht eine Figur weg und gibt damit eine Linie frei, auf der eine andere Figur Schach gibt.',
      'Das ist oft stark, weil der Gegner zuerst das Schach beenden muss.',
    ],
    bild: {
      fen: '4k3/8/8/8/4B3/8/8/4R1K1 w - - 0 1',
      text: 'Der Läufer steht vor dem Turm. Zieht er weg, zum Beispiel nach d3, gibt der Turm Schach.',
      pfeile: [{ von: 'e4', nach: 'd3', farbe: 'weg' }, { von: 'e1', nach: 'e8', farbe: 'weg' }],
    },
    aufgaben: [
      {
        anweisung: 'Ziehe den Springer von e4. Der Turm auf e1 gibt dann Schach auf e8.',
        fen: '4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1',
        loesungen: ['e4c3', 'e4c5', 'e4d2', 'e4d6', 'e4f2', 'e4f6', 'e4g3', 'e4g5'],
        erklaerung: 'Der Springer gibt die Linie e-Linie frei, und der Turm auf e1 steht im Schach zum König auf e8.',
        hinweis: 'Jeder Springerzug von e4 gibt die Linie frei.',
        erwartet: 'schach',
        falsch: [{ zug: 'g1f1', text: 'Ohne Abzug gibt es kein Schach. Die Linie bleibt durch den Springer blockiert.' }],
      },
    ],
  },
  {
    id: 17,
    kapitel: 'Taktik',
    titel: 'Angriff auf ungedeckte Figuren',
    text: [
      'Eine ungedeckte Figur ist ein Ziel. Wenn du sie angreifst und der Gegner sie nicht schützen kann, gewinnst du Material.',
      'Prüfe bei jeder Figur: Wer greift sie an, und wer deckt sie?',
    ],
    bild: {
      fen: '4k3/1p6/2n5/8/6b1/8/8/2R1K1R1 w - - 0 1',
      text: 'Den Läufer auf g4 deckt niemand, den kannst du schlagen. Den Springer auf c6 deckt der Bauer auf b7.',
      pfeile: [{ von: 'g1', nach: 'g4', farbe: 'gruen' }, { von: 'b7', nach: 'c6', farbe: 'rot' }],
    },
    aufgaben: [
      {
        anweisung: 'Schlage den schwarzen Springer auf d4. Er ist nicht gedeckt.',
        fen: '4k3/8/8/8/3n4/8/8/3RK3 w - - 0 1',
        loesungen: ['d1d4'],
        erklaerung: 'Der Springer auf d4 hat keinen Schutz. Der Turm gewinnt ihn ohne Gegenzug.',
        hinweis: 'Der Turm steht auf d1, und der Weg bis d4 ist frei.',
      },
    ],
  },
  {
    id: 18,
    kapitel: 'Strategie',
    titel: 'Der Freibauer',
    text: [
      'Ein Freibauer hat auf seiner Linie und den Nachbarlinien keinen gegnerischen Bauern mehr vor sich. Er kann ungehindert zur Umwandlung ziehen.',
      'Freibauern werden stark, wenn man sie unterstützt. Der Gegner muss sie aufhalten.',
    ],
    bild: {
      fen: '4k3/p6p/8/3P4/8/8/8/4K3 w - - 0 1',
      text: 'Der Bauer auf d5 ist frei: Auf den Linien c, d und e steht kein schwarzer Bauer mehr.',
      pfeile: [{ von: 'd5', nach: 'd8', farbe: 'weg' }],
    },
    aufgaben: [
      {
        anweisung: 'Schiebe den Freibauer auf e5 weiter nach e6.',
        fen: '4k3/8/8/4P3/8/8/8/4K3 w - - 0 1',
        loesungen: ['e5e6'],
        erklaerung: 'Der Bauer auf e5 ist frei. Schwarz hat keinen Bauern, der ihn aufhält, und der Weg zur Umwandlung ist offen.',
        hinweis: 'Der Bauer zieht ein Feld geradeaus.',
        falsch: [{ zug: 'e1d2', text: 'Der König ist wichtig, aber der Freibauer ist jetzt wertvoller. Schiebe ihn zuerst weiter.' }],
      },
    ],
  },
  {
    id: 19,
    kapitel: 'Strategie',
    titel: 'Der Außenposten',
    text: [
      'Ein Außenposten ist ein Feld tief im gegnerischen Lager, das von keinem gegnerischen Bauern angegriffen werden kann.',
      'Ein Springer auf einem Außenposten, der von einem eigenen Bauern gestützt wird, ist oft sehr stark.',
    ],
    bild: {
      fen: '4k3/pp3ppp/3p4/3N4/4P3/8/PPP2PPP/4K3 w - - 0 1',
      text: 'Der Springer auf d5 steht fest: Der Bauer auf e4 deckt ihn, und auf den Linien c und e hat Schwarz keinen Bauern mehr, der ihn vertreiben könnte.',
      pfeile: [{ von: 'e4', nach: 'd5', farbe: 'gruen' }],
    },
    aufgaben: [
      {
        anweisung: 'Bringe den Springer auf den Außenposten d5. Der Bauer auf c4 stützt ihn.',
        fen: '4k3/8/8/8/2P5/2N5/8/4K3 w - - 0 1',
        loesungen: ['c3d5'],
        erklaerung: 'Auf d5 steht der Springer sicher, denn der Bauer auf c4 stützt ihn und kein schwarzer Bauer kann ihn angreifen.',
        hinweis: 'Der Springer auf c3 kann mit einem L-Zug nach d5 springen.',
      },
    ],
  },
  {
    id: 20,
    kapitel: 'Strategie',
    titel: 'Angriff auf den König',
    text: [
      'Angriffe gelingen, wenn mehrere Figuren zusammenwirken. Die Dame allein kann selten matt setzen, zusammen mit anderen Figuren wird es gefährlich.',
      'Achte darauf, dass die Dame auf einem Feld steht, das der Gegner nicht schlagen kann.',
    ],
    bild: {
      fen: '5rk1/5ppp/8/8/8/3Q4/2B2PPP/6K1 w - - 0 1',
      text: 'Dame und Läufer zielen gemeinsam auf h7. Die Dame setzt dort matt, weil der Läufer sie deckt.',
      pfeile: [{ von: 'd3', nach: 'h7', farbe: 'gruen' }],
    },
    aufgaben: [
      {
        anweisung: 'Gib mit der Dame Schach von g6 aus.',
        fen: '6k1/8/8/8/8/3Q4/8/4K3 w - - 0 1',
        loesungen: ['d3g6'],
        erklaerung: 'Die Dame auf g6 steht auf der g-Linie und greift den König auf g8 an. Kein schwarzer Stein kann sie schlagen.',
        hinweis: 'Die Dame zieht diagonal von d3 über e4 und f5 nach g6.',
        erwartet: 'schach',
      },
    ],
  },
  {
    // Alle Stellungen stammen aus echten Partien, siehe src/taktik/angriffe.json.
    id: 21,
    kapitel: 'Strategie',
    titel: 'Matt vorbereiten',
    text: [
      'Such ein Zielfeld: ein Feld am König, das nur er selbst deckt. Kannst du dort mattsetzen, ist es dein Mattfeld.',
      'Hier brauchst du dafür zwei Figuren: Eine setzt matt, die andere deckt sie. Bei anderen Matts nimmt der Helfer dem König nur die Fluchtfelder.',
      'Fehlt noch eine Figur, hol sie mit einem ruhigen Zug heran. Dann droht Matt, und dein Gegner hat nur einen Zug Zeit.',
      'Zähl auch die Fluchtfelder: Je weniger der König hat, desto besser stehen deine Chancen.',
    ],
    bild: {
      fen: 'r3r1k1/2p2p1p/p1n1pBp1/1p1qP3/3P4/5P2/P2Q1P1P/R4RK1 w - - 0 22',
      text: 'Das Feld g7 deckt nur der König, und der Läufer zielt schon darauf. Die Dame zieht nach h6. Von dort droht sie auf g7 matt.',
      pfeile: [{ von: 'f6', nach: 'g7', farbe: 'gruen' }, { von: 'd2', nach: 'h6', farbe: 'weg' }],
      felder: ['g7'],
    },
    weg: {
      partie: '11xBEPWH',
      titel: 'So entsteht ein Angriff',
      fen: 'r1bqk2r/pppp1ppp/2n5/2b1P3/2P3n1/4PN2/PP3PPP/RNBQKB1R w KQkq - 1 6',
      text: 'Dame und Läufer stehen noch auf ihren Startfeldern. In dieser echten Partie kommen sie zusammen.',
      schritte: [
        { titel: 'Bauer nach b3', zuege: ['b2b3'], text: 'Der Bauer macht dem Läufer Platz.', pfeile: [{ von: 'c1', nach: 'b2', farbe: 'weg' }] },
        { titel: 'Läufer nach b2', zuege: ['g4e5', 'c1b2'], text: 'Der Läufer zielt auf g7. Noch steht ein Springer im Weg.', felder: ['e5'], pfeile: [{ von: 'b2', nach: 'g7', farbe: 'weg' }] },
        { titel: 'Dame schlägt auf f3', zuege: ['e5f3', 'd1f3'], text: 'Der Springer ist abgetauscht. Jetzt hat der Läufer freie Bahn.', pfeile: [{ von: 'b2', nach: 'g7', farbe: 'weg' }] },
        { titel: 'Schwarz rochiert', zuege: ['e8g8'], text: 'Jetzt steht der König neben g7. Nur er deckt dieses Feld.', felder: ['g7'] },
        { titel: 'Dame nach g3', zuege: ['f3g3'], text: 'Die Dame kommt dazu. Jetzt droht Matt auf g7.', felder: ['g7'], pfeile: [{ von: 'g3', nach: 'g7', farbe: 'matt' }, { von: 'b2', nach: 'g7', farbe: 'weg' }] },
      ],
      gewinn: 55.6,
      antwort: 'c5b4',
    },
    aufgaben: [
      {
        anweisung: 'Die Dame zielt auf h7. Hol den Springer dazu, damit dort Matt droht.',
        fen: 'rnb1qrk1/ppp2pp1/2n1p3/4P2Q/5P2/b1P2NB1/PP4PP/3RK2R w K - 0 15',
        loesungen: ['f3g5'],
        erklaerung: 'Der Springer auf g5 deckt h7. Jetzt droht die Dame dort matt.',
        hinweis: 'Von f3 aus erreicht der Springer ein Feld, von dem er h7 deckt.',
        falsch: [{ zug: 'h5h7', text: 'Auf h7 deckt noch niemand deine Dame. Der König schlägt sie einfach.' }],
      },
      {
        anweisung: 'Schwarz konnte das Matt nicht verhindern. Setz matt.',
        fen: 'rnb1qrk1/1pp2pp1/p1n1p3/4P1NQ/5P2/b1P3B1/PP4PP/3RK2R w K - 0 16',
        loesungen: ['h5h7'],
        erklaerung: 'Der Springer deckt die Dame auf h7, und der König hat kein freies Feld mehr.',
        hinweis: 'Welches Feld am König deckt nur er selbst?',
        erwartet: 'matt',
      },
      {
        nr: 4,
        nachtrag: true,
        anweisung: 'Finde das Mattfeld und den Helfer selbst. Droh Matt.',
        fen: 'r4rk1/p2qnp1p/3p2p1/1PpP4/2P1B3/4B3/P4PPP/Q4RK1 w - - 1 18',
        loesungen: ['e3h6'],
        erklaerung: 'Das Mattfeld ist g7. Der Läufer auf h6 deckt es, und die Dame droht dort matt.',
        hinweis: 'Deine Dame zielt schon auf ein Feld am König. Welche Figur kann es decken?',
        falsch: [{ zug: 'a1g7', text: 'Das Feld stimmt. Aber noch deckt niemand deine Dame, und der König schlägt sie.' }],
      },
      {
        nr: 2,
        anweisung: 'Diesmal ist g7 das Zielfeld. Welcher Turm hilft der Dame?',
        fen: '5r1k/5p1p/1qr1pp2/p7/1b1P2Q1/2NR3P/PP3PP1/1KR5 w - - 2 24',
        loesungen: ['d3g3'],
        erklaerung: 'Der Turm auf g3 steht hinter der Dame. Jetzt droht sie auf g7 matt.',
        hinweis: 'Der Turm muss auf dieselbe Linie wie die Dame.',
        falsch: [{ zug: 'g4g7', text: 'Auf g7 deckt noch niemand deine Dame. Der König schlägt sie einfach.' }],
      },
      {
        nr: 3,
        anweisung: 'Jetzt ohne Hilfe: Finde das Zielfeld und droh dort Matt.',
        fen: 'r2qr1k1/2p2p2/1p1p1nnQ/p2Pp2b/P1P1P2N/2PB4/5PP1/2KR3R w - - 5 19',
        loesungen: ['h4f5'],
        erklaerung: 'Das Feld g7 deckt nur der König. Der Springer auf f5 zielt darauf, und die Dame droht dort matt.',
        hinweis: 'Die Dame zielt schon auf g7. Welche Figur kann das auch?',
        falsch: [{ zug: 'h6g7', text: 'Das Feld stimmt. Aber noch deckt niemand deine Dame, und der König schlägt sie.' }],
      },
    ],
    danach: { text: 'Matt aufbauen üben', ziel: '/aufgaben/aufbau' },
  },
]

export const KAPITEL: Kapitel[] = ['Grundlagen', 'Regeln', 'Figuren und Zentrum', 'Taktik', 'Strategie']
