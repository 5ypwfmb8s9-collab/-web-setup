// Eröffnungen von Anfang an: die gängigsten Eröffnungen Zug für Zug, mit dem Grund für jeden Zug.
// Jede Linie ist in kurse.test.ts geprüft: Alle Züge sind legal, und die Linie steht im Eröffnungsbuch.
import { Chess, type Move } from 'chess.js'

/** Zug in englischer Kurzschreibweise und warum man ihn spielt. */
type Schritt = [san: string, warum: string]

export interface Linie {
  titel: string
  /** Übernimmt die ersten `ab` Halbzüge der ersten Linie. */
  ab?: number
  zuege: Schritt[]
  /** Was danach zu tun ist. */
  danach: string
}

export interface Kurs {
  id: string
  name: string
  /** Diese Seite übst du. */
  farbe: 'w' | 'b'
  kurz: string
  linien: Linie[]
}

export const KURSE: Kurs[] = [
  {
    id: 'italienisch', name: 'Italienische Partie', farbe: 'w', kurz: 'Schnell entwickeln und auf f7 zielen. Der beste Einstieg.',
    linien: [
      {
        titel: 'Ruhiger Aufbau mit d3',
        zuege: [
          ['e4', 'Der Bauer besetzt die Mitte und öffnet Wege für Dame und Läufer.'],
          ['e5', 'Schwarz nimmt sich ebenfalls einen Platz in der Mitte.'],
          ['Nf3', 'Der Springer entwickelt sich und greift gleich den Bauern auf e5 an.'],
          ['Nc6', 'Schwarz deckt e5 und entwickelt dabei eine Figur.'],
          ['Bc4', 'Der Läufer zielt auf f7. Dieses Feld deckt am Anfang nur der König.'],
          ['Bc5', 'Schwarz macht dasselbe und schaut auf f2.'],
          ['c3', 'Der Bauer bereitet d4 vor und gibt dem Läufer später ein Rückzugsfeld auf c2.'],
          ['Nf6', 'Schwarz entwickelt sich und greift den Bauern auf e4 an.'],
          ['d3', 'Das deckt e4 und öffnet den Weg für den Läufer auf c1.'],
          ['d6', 'Schwarz stützt e5 und macht den Läufer auf c8 frei.'],
          ['O-O', 'Der König kommt in Sicherheit, und der Turm rückt zur Mitte.'],
          ['O-O', 'Auch Schwarz bringt den König in Sicherheit.'],
        ],
        danach: 'Bring den Springer über d2 ins Spiel, stell den Turm nach e1 und spiel d4, wenn alles bereitsteht.',
      },
      {
        titel: 'Gleich in die Mitte mit d4', ab: 8,
        zuege: [
          ['d4', 'Weiß greift mit dem Bauern die Mitte und zugleich den Läufer auf c5 an.'],
          ['exd4', 'Schwarz schlägt, denn e5 und der Läufer sind zugleich angegriffen.'],
          ['cxd4', 'Zwei Bauern stehen nebeneinander in der Mitte, und der Läufer muss schon wieder ziehen.'],
          ['Bb4+', 'Mit Schach gewinnt Schwarz Zeit.'],
          ['Bd2', 'Der Läufer stellt sich dazwischen und bietet den Abtausch an.'],
          ['Bxd2+', 'Schwarz nimmt den Tausch an.'],
          ['Nbxd2', 'Der Springer schlägt zurück, entwickelt sich und deckt e4.'],
          ['d5', 'Schwarz sprengt die Mitte, bevor sie zu stark wird.'],
        ],
        danach: 'Nach dem Tausch auf d5 hast du einen einzelnen Bauern auf d4 und dafür freies Spiel. Rochiere und stell die Türme auf die offenen Linien.',
      },
      {
        titel: 'Schwarz spielt Sf6', ab: 5,
        zuege: [
          ['Nf6', 'Schwarz greift sofort den Bauern auf e4 an. Das ist das Zweispringerspiel.'],
          ['d3', 'Sicher und gut: e4 ist gedeckt, und du entwickelst in Ruhe weiter.'],
          ['Be7', 'Schwarz macht sich bereit zur Rochade.'],
          ['O-O', 'Erst den König in Sicherheit, dann kommt der Plan.'],
          ['O-O', 'Schwarz tut es dir nach.'],
          ['Re1', 'Der Turm stützt e4 und bereitet den Vorstoß in der Mitte vor.'],
          ['d6', 'Schwarz deckt e5 noch einmal.'],
        ],
        danach: 'Spiel c3, bring den Springer über d2 und f1 nach g3 und bereite d4 vor.',
      },
    ],
  },
  {
    id: 'spanisch', name: 'Spanische Partie', farbe: 'w', kurz: 'Langfristiger Druck auf die schwarze Mitte. Der Klassiker.',
    linien: [
      {
        titel: 'Hauptweg mit a6',
        zuege: [
          ['e4', 'Der Bauer besetzt die Mitte und öffnet Wege für Dame und Läufer.'],
          ['e5', 'Schwarz hält in der Mitte dagegen.'],
          ['Nf3', 'Der Springer greift den Bauern auf e5 an.'],
          ['Nc6', 'Schwarz deckt e5 mit einem Springer.'],
          ['Bb5', 'Der Läufer bedrängt genau den Springer, der e5 deckt.'],
          ['a6', 'Schwarz fragt den Läufer, ob er schlagen oder zurückgehen will.'],
          ['Ba4', 'Der Läufer bleibt auf der Schräge und hält den Druck aufrecht.'],
          ['Nf6', 'Schwarz entwickelt sich und greift e4 an.'],
          ['O-O', 'Der König steht sicher. Auf e4 darf Schwarz schlagen, denn der Turm holt sich den Bauern auf der e-Linie meist zurück.'],
          ['Be7', 'Schwarz schließt die e-Linie vor dem König und bereitet die Rochade vor.'],
          ['Re1', 'Jetzt ist e4 gedeckt, und Schlagen auf c6 mit Angriff auf e5 wird zur echten Drohung.'],
          ['b5', 'Schwarz vertreibt den Läufer, bevor er auf c6 schlägt.'],
          ['Bb3', 'Der Läufer schaut nun auf f7.'],
          ['d6', 'Schwarz deckt e5 und öffnet den Weg für den Läufer auf c8.'],
          ['c3', 'Das bereitet d4 vor und hält c2 als Rückzugsfeld frei.'],
          ['O-O', 'Schwarz bringt den König in Sicherheit.'],
        ],
        danach: 'Spiel h3 gegen Lg4 und danach d4. Der Springer von b1 geht über d2 und f1 nach g3.',
      },
      {
        titel: 'Berliner Verteidigung', ab: 5,
        zuege: [
          ['Nf6', 'Schwarz greift lieber gleich e4 an, statt den Läufer zu fragen.'],
          ['d3', 'Du deckst e4 und vermeidest den frühen Damentausch.'],
          ['Bc5', 'Der Läufer stellt sich aktiv auf und schaut auf f2.'],
          ['c3', 'Das bereitet d4 vor, mit Angriff auf den Läufer.'],
          ['O-O', 'Schwarz bringt den König in Sicherheit.'],
          ['O-O', 'Auch dein König steht jetzt sicher.'],
          ['d6', 'Schwarz deckt e5 und macht den Läufer auf c8 frei.'],
        ],
        danach: 'Bring den Springer über d2 ins Spiel, stell den Turm nach e1 und warte auf den richtigen Moment für d4.',
      },
    ],
  },
  {
    id: 'schottisch', name: 'Schottische Partie', farbe: 'w', kurz: 'Die Mitte sofort öffnen und freies Figurenspiel bekommen.',
    linien: [
      {
        titel: 'Schwarz spielt Lc5',
        zuege: [
          ['e4', 'Der Bauer besetzt die Mitte.'],
          ['e5', 'Schwarz hält dagegen.'],
          ['Nf3', 'Der Springer greift e5 an.'],
          ['Nc6', 'Schwarz deckt e5.'],
          ['d4', 'Weiß öffnet sofort die Mitte, solange Schwarz noch wenig entwickelt hat.'],
          ['exd4', 'Schwarz schlägt, denn e5 steht unter doppeltem Druck.'],
          ['Nxd4', 'Der Springer steht stark in der Mitte.'],
          ['Bc5', 'Schwarz entwickelt sich und greift den Springer an.'],
          ['Be3', 'Der Läufer deckt den Springer und droht, auf c6 zu schlagen und danach c5 zu holen.'],
          ['Qf6', 'Schwarz greift d4 ein drittes Mal an.'],
          ['c3', 'Der Bauer deckt den Springer fest ab.'],
          ['Nge7', 'Der Springer entwickelt sich und lässt der Dame das Feld f6.'],
        ],
        danach: 'Spiel Lc4 und rochiere. Danach hilft f4, um in der Mitte vorzugehen.',
      },
      {
        titel: 'Schwarz spielt Sf6', ab: 7,
        zuege: [
          ['Nf6', 'Schwarz entwickelt sich und greift e4 an.'],
          ['Nxc6', 'Du tauschst, bevor du den Bauern vorschiebst.'],
          ['bxc6', 'Schwarz schlägt zur Mitte hin zurück.'],
          ['e5', 'Der Bauer greift den Springer an und gewinnt Raum.'],
          ['Qe7', 'Schwarz fesselt den Bauern an den König. Er darf den Springer deshalb nicht schlagen.'],
          ['Qe2', 'Die Dame deckt e5 und hebt die Fesselung auf. Jetzt ist der Springer wirklich angegriffen.'],
          ['Nd5', 'Der Springer weicht in die Mitte aus.'],
          ['c4', 'Und gleich wird er noch einmal angegriffen.'],
        ],
        danach: 'Halt den Bauern auf e5. Er nimmt Schwarz den Platz. Entwickle dann mit b3 und Lb2 oder Sd2.',
      },
    ],
  },
  {
    id: 'wienerisch', name: 'Wiener Partie', farbe: 'w', kurz: 'Erst der Springer nach c3, dann der Vorstoß mit f4.',
    linien: [
      {
        titel: 'Wiener Gambit',
        zuege: [
          ['e4', 'Der Bauer besetzt die Mitte.'],
          ['e5', 'Schwarz hält dagegen.'],
          ['Nc3', 'Der Springer deckt e4 und lässt den f-Bauern frei.'],
          ['Nf6', 'Schwarz entwickelt sich und schaut auf e4.'],
          ['f4', 'Weiß greift e5 mit einem Bauern an.'],
          ['d5', 'Die beste Antwort: Schwarz schlägt in der Mitte zurück.'],
          ['fxe5', 'Der Bauer schlägt und greift den Springer an.'],
          ['Nxe4', 'Der Springer schlägt in der Mitte.'],
          ['Nf3', 'Du entwickelst dich und verhinderst das Schach auf h4.'],
          ['Be7', 'Schwarz bereitet die Rochade vor.'],
          ['d4', 'Die Mitte ist fest, und der Läufer auf c1 bekommt freie Bahn.'],
          ['O-O', 'Schwarz bringt den König in Sicherheit.'],
        ],
        danach: 'Spiel Ld3 und rochiere. Dein Turm auf der f-Linie und der Bauer auf e5 helfen beim Angriff auf den König.',
      },
    ],
  },
  {
    id: 'damengambit', name: 'Damengambit', farbe: 'w', kurz: 'Ein Bauernangebot, um die Mitte zu erobern.',
    linien: [
      {
        titel: 'Schwarz lehnt ab',
        zuege: [
          ['d4', 'Der Bauer besetzt die Mitte und ist durch die Dame gedeckt.'],
          ['d5', 'Schwarz verhindert, dass du auch noch e4 spielst.'],
          ['c4', 'Du greifst d5 von der Seite an. Schlägt Schwarz, gehört dir die Mitte.'],
          ['e6', 'Schwarz deckt d5 und lehnt das Angebot ab.'],
          ['Nc3', 'Der Springer macht mehr Druck auf d5.'],
          ['Nf6', 'Schwarz deckt d5 noch einmal.'],
          ['Bg5', 'Der Läufer fesselt den Springer, der d5 deckt, an die Dame.'],
          ['Be7', 'Schwarz löst die Fesselung und bereitet die Rochade vor.'],
          ['e3', 'Der Bauer stützt d4 und macht den Läufer auf f1 frei.'],
          ['O-O', 'Schwarz bringt den König in Sicherheit.'],
          ['Nf3', 'Der Springer entwickelt sich und schaut auf e5.'],
          ['Nbd7', 'Schwarz entwickelt sich und bereitet c5 vor.'],
        ],
        danach: 'Stell den Turm nach c1, den Läufer nach d3 und rochiere. Danach entscheidest du, wann auf d5 getauscht wird.',
      },
      {
        titel: 'Schwarz nimmt an', ab: 3,
        zuege: [
          ['dxc4', 'Schwarz nimmt den Bauern, gibt aber die Mitte auf.'],
          ['Nf3', 'Der Springer deckt d4 und verhindert e5.'],
          ['Nf6', 'Schwarz entwickelt sich und verhindert e4.'],
          ['e3', 'Der Läufer auf f1 greift jetzt c4 an und holt den Bauern zurück.'],
          ['e6', 'Schwarz hält nicht am Bauern fest, sondern entwickelt sich.'],
          ['Bxc4', 'Der Bauer ist zurück, und der Läufer steht aktiv.'],
          ['c5', 'Schwarz greift deine Mitte an.'],
          ['O-O', 'Erst der König, dann der Kampf um die Mitte.'],
          ['a6', 'Schwarz bereitet b5 mit Angriff auf den Läufer vor.'],
        ],
        danach: 'Bereite e4 vor, zum Beispiel mit De2 und Td1. Die offene Mitte hilft deinen Figuren.',
      },
      {
        titel: 'Slawische Verteidigung', ab: 3,
        zuege: [
          ['c6', 'Schwarz deckt d5 mit dem c-Bauern. Der Läufer auf c8 behält so freie Bahn.'],
          ['Nf3', 'Der Springer entwickelt sich und schaut auf e5.'],
          ['Nf6', 'Schwarz deckt d5 noch einmal.'],
          ['Nc3', 'Mehr Druck auf d5.'],
          ['dxc4', 'Schwarz nimmt den Bauern und will ihn mit b5 behalten.'],
          ['a4', 'Du verhinderst b5. So bleibt der Bauer auf c4 angreifbar.'],
          ['Bf5', 'Der Läufer kommt nach draußen und überwacht e4.'],
          ['e3', 'Der Läufer auf f1 greift jetzt c4 an.'],
          ['e6', 'Schwarz macht den Läufer auf f8 frei.'],
          ['Bxc4', 'Der Bauer ist zurück, und du bist gut entwickelt.'],
        ],
        danach: 'Rochiere und bereite e4 vor, etwa mit De2. Damit gewinnst du Raum und greifst den Läufer auf f5 an.',
      },
    ],
  },
  {
    id: 'london', name: 'Londoner System', farbe: 'w', kurz: 'Fast immer derselbe Aufbau. Leicht zu merken und stabil.',
    linien: [
      {
        titel: 'Der Aufbau',
        zuege: [
          ['d4', 'Der Bauer besetzt die Mitte.'],
          ['d5', 'Schwarz verhindert e4.'],
          ['Nf3', 'Der Springer entwickelt sich und kontrolliert e5.'],
          ['Nf6', 'Schwarz entwickelt sich ebenso.'],
          ['Bf4', 'Der Läufer kommt heraus, bevor e3 ihn einsperrt. Das ist die Idee des Systems.'],
          ['c5', 'Schwarz greift d4 an.'],
          ['e3', 'Der Bauer deckt d4 und macht den zweiten Läufer frei.'],
          ['Nc6', 'Schwarz erhöht den Druck auf d4.'],
          ['Nbd2', 'Der Springer kommt nach d2, damit der c-Bauer frei bleibt.'],
          ['e6', 'Schwarz stützt d5 und bereitet Ld6 vor.'],
          ['c3', 'Jetzt steht die Pyramide aus b2, c3 und d4. Sie ist schwer anzugreifen.'],
        ],
        danach: 'Der Läufer geht nach d3, dann rochierst du. Der Springer springt nach e5, und der Angriff läuft gegen den König.',
      },
      {
        titel: 'Gegen e6 und Sf6',
        zuege: [
          ['d4', 'Der Bauer besetzt die Mitte.'],
          ['Nf6', 'Schwarz entwickelt sich und verhindert e4.'],
          ['Nf3', 'Der Springer entwickelt sich und kontrolliert e5.'],
          ['e6', 'Schwarz macht den Läufer auf f8 frei und lässt offen, wohin die Bauern gehen.'],
          ['Bf4', 'Auch hier kommt der Läufer vor e3 heraus.'],
        ],
        danach: 'Der Aufbau bleibt gleich: e3, Ld3, Sbd2, c3 und die Rochade. Nur die Reihenfolge ändert sich.',
      },
    ],
  },
  {
    id: 'englisch', name: 'Englische Eröffnung', farbe: 'w', kurz: 'Die Mitte von der Seite angreifen, ohne sich früh festzulegen.',
    linien: [
      {
        titel: 'Schwarz antwortet e5',
        zuege: [
          ['c4', 'Der Bauer kontrolliert d5 von der Seite.'],
          ['e5', 'Schwarz besetzt die Mitte. Jetzt spielst du Sizilianisch mit einem Zug mehr.'],
          ['Nc3', 'Der Springer kontrolliert d5 und e4.'],
          ['Nf6', 'Schwarz entwickelt sich und bereitet d5 vor.'],
          ['Nf3', 'Der Springer greift e5 an.'],
          ['Nc6', 'Schwarz deckt den Bauern.'],
          ['g3', 'Der Läufer soll nach g2 und von dort die lange Schräge beherrschen.'],
          ['d5', 'Schwarz öffnet die Mitte.'],
          ['cxd5', 'Du tauschst deinen Seitenbauern gegen einen Mittelbauern.'],
          ['Nxd5', 'Der Springer schlägt zurück.'],
          ['Bg2', 'Der Läufer steht auf der langen Schräge. Zieht der Springer auf f3 weg, wirkt er bis nach b7.'],
          ['Nb6', 'Der Springer weicht aus. Sonst könntest du auf d5 tauschen und die Dame mit einem Abzug angreifen.'],
        ],
        danach: 'Rochiere, spiel d3 und drück mit Tb1 und b4 auf den Damenflügel.',
      },
    ],
  },
  {
    id: 'sizilianisch', name: 'Sizilianische Verteidigung', farbe: 'b', kurz: 'Gegen 1. e4: kämpferisch und auf Gegenangriff ausgelegt.',
    linien: [
      {
        titel: 'Najdorf',
        zuege: [
          ['e4', 'Weiß besetzt die Mitte.'],
          ['c5', 'Du kontrollierst d4 von der Seite. Spielt Weiß d4, tauschst du einen Seitenbauern gegen einen Mittelbauern.'],
          ['Nf3', 'Weiß entwickelt sich und bereitet d4 vor.'],
          ['d6', 'Der Bauer kontrolliert e5 und macht den Läufer auf c8 frei.'],
          ['d4', 'Weiß öffnet die Mitte.'],
          ['cxd4', 'Du tauschst. Danach hast du zwei Mittelbauern, Weiß nur einen.'],
          ['Nxd4', 'Der Springer steht stark in der Mitte.'],
          ['Nf6', 'Du greifst e4 an und zwingst Weiß, ihn zu decken.'],
          ['Nc3', 'Weiß deckt e4.'],
          ['a6', 'Der Zug nimmt den weißen Figuren das Feld b5 und bereitet b5 vor.'],
        ],
        danach: 'Spiel e5 oder e6, entwickle mit Le7 und rochiere. Dein Gegenspiel läuft über die offene c-Linie.',
      },
      {
        titel: 'Drachen', ab: 9,
        zuege: [
          ['g6', 'Der Läufer soll nach g7 und die lange Schräge beherrschen.'],
          ['Be3', 'Weiß stützt den Springer auf d4.'],
          ['Bg7', 'Der Läufer steht auf der langen Schräge. Er wirkt, sobald der Springer auf f6 zieht.'],
          ['f3', 'Weiß festigt e4 und verhindert Sg4.'],
          ['O-O', 'Dein König steht hinter dem Läufer.'],
          ['Qd2', 'Weiß bereitet die lange Rochade und Lh6 vor.'],
          ['Nc6', 'Du entwickelst dich und greifst d4 an.'],
        ],
        danach: 'Weiß greift oft mit h4 an. Du bist schneller, wenn du die c-Linie besetzt und den Springer über e5 nach c4 bringst.',
      },
      {
        titel: 'Gegen 2. c3', ab: 2,
        zuege: [
          ['c3', 'Weiß will d4 spielen und mit dem c-Bauern zurückschlagen.'],
          ['d5', 'Du schlägst sofort in der Mitte zu. Das Feld c3 ist besetzt, der Springer kann deine Dame dort nicht angreifen.'],
          ['exd5', 'Weiß tauscht.'],
          ['Qxd5', 'Die Dame steht hier ausnahmsweise früh gut.'],
          ['d4', 'Weiß besetzt die Mitte.'],
          ['Nf6', 'Du entwickelst dich weiter.'],
          ['Nf3', 'Weiß entwickelt sich und deckt d4.'],
          ['e6', 'Der Läufer auf f8 bekommt freie Bahn.'],
        ],
        danach: 'Spiel Sc6, Le7 und rochiere. Der Bauer auf d4 ist dein Ziel.',
      },
    ],
  },
  {
    id: 'franzoesisch', name: 'Französische Verteidigung', farbe: 'b', kurz: 'Gegen 1. e4: fester Stand und Angriff auf die weiße Mitte.',
    linien: [
      {
        titel: 'Vorstoß mit e5',
        zuege: [
          ['e4', 'Weiß besetzt die Mitte.'],
          ['e6', 'Du bereitest d5 vor und stützt es gleich.'],
          ['d4', 'Weiß baut zwei Bauern in der Mitte auf.'],
          ['d5', 'Jetzt greifst du e4 an.'],
          ['e5', 'Weiß schiebt vorbei und gewinnt Raum.'],
          ['c5', 'Du greifst die Bauernkette dort an, wo sie beginnt: auf d4.'],
          ['c3', 'Weiß stützt d4.'],
          ['Nc6', 'Der Springer macht mehr Druck auf d4.'],
          ['Nf3', 'Weiß deckt d4 noch einmal.'],
          ['Qb6', 'Die Dame greift b2 an und hilft gegen d4.'],
        ],
        danach: 'Bring den Springer über e7 nach f5. So greifen alle Figuren d4 an. Dein Läufer auf c8 braucht Geduld.',
      },
      {
        titel: 'Winawer', ab: 4,
        zuege: [
          ['Nc3', 'Weiß deckt e4 mit dem Springer.'],
          ['Bb4', 'Du fesselst den Springer. Damit ist e4 wieder angegriffen.'],
          ['e5', 'Weiß schiebt am Druck vorbei.'],
          ['c5', 'Wieder greifst du d4 an.'],
          ['a3', 'Weiß fragt den Läufer.'],
          ['Bxc3+', 'Du tauschst und gibst Weiß Doppelbauern auf der c-Linie.'],
          ['bxc3', 'Weiß hat das Läuferpaar, aber schwache Bauern.'],
          ['Ne7', 'Der Springer deckt g7 und kann nach f5.'],
        ],
        danach: 'Greif die Bauern auf der c-Linie an. Pass auf deinen Königsflügel auf, dort fehlt der schwarzfeldrige Läufer.',
      },
      {
        titel: 'Abtausch', ab: 4,
        zuege: [
          ['exd5', 'Weiß tauscht und sucht eine ruhige Stellung.'],
          ['exd5', 'Du schlägst zurück. Jetzt ist auch dein Läufer auf c8 frei.'],
          ['Nf3', 'Weiß entwickelt sich.'],
          ['Nf6', 'Auch du entwickelst dich.'],
          ['Bd3', 'Der Läufer schaut auf h7.'],
          ['Bd6', 'Dein Läufer schaut genauso auf h2.'],
          ['O-O', 'Weiß bringt den König in Sicherheit.'],
          ['O-O', 'Und du deinen.'],
        ],
        danach: 'Die Stellung ist ausgeglichen. Fessle den Springer mit Lg4 und stell die Türme auf die offene e-Linie.',
      },
    ],
  },
  {
    id: 'carokann', name: 'Caro-Kann-Verteidigung', farbe: 'b', kurz: 'Gegen 1. e4: solide, und der Läufer auf c8 kommt frei.',
    linien: [
      {
        titel: 'Klassisch',
        zuege: [
          ['e4', 'Weiß besetzt die Mitte.'],
          ['c6', 'Du bereitest d5 vor, ohne den Läufer auf c8 einzusperren.'],
          ['d4', 'Weiß baut zwei Bauern in der Mitte auf.'],
          ['d5', 'Du greifst e4 an.'],
          ['Nc3', 'Weiß deckt e4.'],
          ['dxe4', 'Du tauschst einen Bauern aus der weißen Mitte.'],
          ['Nxe4', 'Der Springer schlägt zurück.'],
          ['Bf5', 'Der Läufer kommt heraus und greift den Springer an.'],
          ['Ng3', 'Der Springer weicht aus und greift den Läufer an.'],
          ['Bg6', 'Der Läufer bleibt auf seiner guten Schräge.'],
          ['h4', 'Weiß droht, den Läufer mit h5 zu fangen.'],
          ['h6', 'Du schaffst dem Läufer ein Fluchtfeld auf h7.'],
          ['Nf3', 'Weiß entwickelt sich und schaut auf e5.'],
          ['Nd7', 'Der Springer verhindert, dass Weiß bequem nach e5 springt.'],
        ],
        danach: 'Spiel e6, Sgf6 und Le7. Deine Stellung hat kaum Schwächen. Später befreist du dich mit c5.',
      },
      {
        titel: 'Vorstoß mit e5', ab: 4,
        zuege: [
          ['e5', 'Weiß gewinnt Raum.'],
          ['Bf5', 'Der Läufer kommt heraus, bevor e6 ihn einsperrt. Das ist der Vorteil gegenüber Französisch.'],
          ['Nf3', 'Weiß entwickelt sich ruhig.'],
          ['e6', 'Jetzt darf der Bauer ziehen.'],
          ['Be2', 'Weiß bereitet die Rochade vor.'],
          ['c5', 'Du greifst die Bauernkette bei d4 an.'],
        ],
        danach: 'Entwickle mit Sc6 und Sge7 und drück auf d4.',
      },
      {
        titel: 'Abtausch', ab: 4,
        zuege: [
          ['exd5', 'Weiß tauscht.'],
          ['cxd5', 'Du schlägst zur Mitte hin zurück.'],
          ['Bd3', 'Der Läufer nimmt deinem Läufer das Feld f5.'],
          ['Nc6', 'Du greifst d4 an.'],
          ['c3', 'Weiß stützt d4.'],
          ['Nf6', 'Du entwickelst dich.'],
          ['Bf4', 'Der Läufer beherrscht e5.'],
          ['Bg4', 'Dein Läufer kommt mit Angriff auf die Dame heraus.'],
        ],
        danach: 'Spiel e6 und Ld6, um den starken Läufer zu tauschen. Danach hilft b5 bis b4 gegen die weißen Bauern.',
      },
    ],
  },
  {
    id: 'skandinavisch', name: 'Skandinavische Verteidigung', farbe: 'b', kurz: 'Gegen 1. e4: sofort zuschlagen. Wenig Theorie, klarer Plan.',
    linien: [
      {
        titel: 'Dame nach a5',
        zuege: [
          ['e4', 'Weiß besetzt die Mitte.'],
          ['d5', 'Du greifst den Bauern sofort an.'],
          ['exd5', 'Weiß schlägt.'],
          ['Qxd5', 'Du holst den Bauern mit der Dame zurück.'],
          ['Nc3', 'Weiß entwickelt sich mit Angriff auf die Dame.'],
          ['Qa5', 'Hier steht die Dame sicher und schaut auf den Springer.'],
          ['d4', 'Weiß besetzt die Mitte.'],
          ['Nf6', 'Du entwickelst dich.'],
          ['Nf3', 'Weiß entwickelt sich ebenso.'],
          ['c6', 'Die Dame bekommt einen Rückweg, und b5 und d5 sind gedeckt.'],
          ['Bc4', 'Der Läufer schaut auf f7.'],
          ['Bf5', 'Dein Läufer kommt heraus, bevor e6 folgt.'],
        ],
        danach: 'Spiel e6, Sbd7 und Le7. Du stehst ähnlich fest wie im Caro-Kann.',
      },
      {
        titel: 'Springer zuerst', ab: 3,
        zuege: [
          ['Nf6', 'Du holst den Bauern später mit dem Springer. So wird die Dame nicht angegriffen.'],
          ['d4', 'Weiß hält nicht am Bauern fest und besetzt die Mitte.'],
          ['Nxd5', 'Jetzt ist der Bauer zurück.'],
          ['Nf3', 'Weiß entwickelt sich.'],
          ['g6', 'Dein Läufer soll nach g7 und auf d4 drücken.'],
        ],
        danach: 'Spiel Lg7 und rochiere. Nach c4 geht der Springer nach b6, und du greifst d4 an.',
      },
    ],
  },
  {
    id: 'offen', name: 'Offene Spiele mit 1. … e5', farbe: 'b', kurz: 'Gegen 1. e4: klassisch dagegenhalten und schnell entwickeln.',
    linien: [
      {
        titel: 'Gegen Italienisch',
        zuege: [
          ['e4', 'Weiß besetzt die Mitte.'],
          ['e5', 'Du nimmst dir den gleichen Platz.'],
          ['Nf3', 'Weiß greift e5 an.'],
          ['Nc6', 'Du deckst den Bauern und entwickelst dich.'],
          ['Bc4', 'Der Läufer zielt auf f7.'],
          ['Bc5', 'Dein Läufer steht genauso aktiv.'],
          ['c3', 'Weiß bereitet d4 vor.'],
          ['Nf6', 'Du greifst e4 an, bevor Weiß die Mitte erobert.'],
          ['d3', 'Weiß deckt ruhig.'],
          ['d6', 'Du deckst e5 und machst den Läufer auf c8 frei.'],
          ['O-O', 'Weiß rochiert.'],
          ['O-O', 'Auch dein König steht jetzt sicher.'],
        ],
        danach: 'Spiel a6 mit Platz für den Läufer auf a7, dann Se7 bis g6 oder d5, wenn es geht.',
      },
      {
        titel: 'Gegen Spanisch', ab: 4,
        zuege: [
          ['Bb5', 'Der Läufer bedrängt den Springer, der e5 deckt.'],
          ['a6', 'Du fragst den Läufer. Schlägt er auf c6, hat Weiß e5 noch nicht gewonnen, denn nach Sxe5 holt Dd4 den Bauern zurück.'],
          ['Ba4', 'Der Läufer hält den Druck.'],
          ['Nf6', 'Du greifst e4 an.'],
          ['O-O', 'Weiß rochiert.'],
          ['Be7', 'Du schließt die e-Linie und bereitest die Rochade vor.'],
          ['Re1', 'Weiß deckt e4 und droht jetzt, e5 zu gewinnen.'],
          ['b5', 'Du vertreibst den Läufer rechtzeitig.'],
          ['Bb3', 'Der Läufer schaut auf f7.'],
          ['d6', 'Du deckst e5 fest.'],
        ],
        danach: 'Rochiere. Danach bringst du mit Sa5 und c5 deine Bauern am Damenflügel in Bewegung.',
      },
    ],
  },
  {
    id: 'abgelehnt', name: 'Abgelehntes Damengambit', farbe: 'b', kurz: 'Gegen 1. d4: die Mitte halten und gesund entwickeln.',
    linien: [
      {
        titel: 'Klassisch',
        zuege: [
          ['d4', 'Weiß besetzt die Mitte.'],
          ['d5', 'Du verhinderst e4.'],
          ['c4', 'Weiß greift d5 an.'],
          ['e6', 'Du deckst d5 und hältst die Mitte.'],
          ['Nc3', 'Mehr Druck auf d5.'],
          ['Nf6', 'Du deckst d5 noch einmal und entwickelst dich.'],
          ['Bg5', 'Weiß fesselt den Springer an die Dame.'],
          ['Be7', 'Du löst die Fesselung.'],
          ['e3', 'Weiß macht den Läufer auf f1 frei.'],
          ['O-O', 'Dein König steht sicher.'],
          ['Nf3', 'Weiß entwickelt sich.'],
          ['Nbd7', 'Du stützt den Springer auf f6 und bereitest c5 vor.'],
        ],
        danach: 'Schlag auf c4, sobald der weiße Läufer gezogen hat, und spiel dann c5. Mit b6 und Lb7 befreist du den Läufer von c8.',
      },
    ],
  },
  {
    id: 'slawisch', name: 'Slawische Verteidigung', farbe: 'b', kurz: 'Gegen 1. d4: d5 stützen und den Läufer von c8 frei halten.',
    linien: [
      {
        titel: 'Hauptweg',
        zuege: [
          ['d4', 'Weiß besetzt die Mitte.'],
          ['d5', 'Du verhinderst e4.'],
          ['c4', 'Weiß greift d5 an.'],
          ['c6', 'Du deckst d5, und der Läufer auf c8 behält freie Bahn.'],
          ['Nf3', 'Weiß entwickelt sich.'],
          ['Nf6', 'Du entwickelst dich und deckst d5.'],
          ['Nc3', 'Mehr Druck auf d5.'],
          ['dxc4', 'Jetzt nimmst du den Bauern. Weiß muss Zeit aufwenden, um ihn zurückzuholen.'],
          ['a4', 'Weiß verhindert b5.'],
          ['Bf5', 'Der Läufer kommt heraus und überwacht e4.'],
          ['e3', 'Weiß greift c4 mit dem Läufer an.'],
          ['e6', 'Du machst den Läufer auf f8 frei.'],
          ['Bxc4', 'Weiß holt den Bauern zurück.'],
          ['Bb4', 'Du fesselst den Springer und kämpfst um e4. Der a-Bauer steht schon auf a4 und kann den Läufer nicht mehr vertreiben.'],
        ],
        danach: 'Rochiere, spiel Sbd7 und verhindere e4 so lange wie möglich.',
      },
    ],
  },
  {
    id: 'koenigsindisch', name: 'Königsindische Verteidigung', farbe: 'b', kurz: 'Gegen 1. d4: Weiß die Mitte lassen und sie dann angreifen.',
    linien: [
      {
        titel: 'Klassisch',
        zuege: [
          ['d4', 'Weiß besetzt die Mitte.'],
          ['Nf6', 'Du verhinderst e4 vorerst.'],
          ['c4', 'Weiß gewinnt Raum.'],
          ['g6', 'Der Läufer soll nach g7.'],
          ['Nc3', 'Weiß bereitet e4 vor.'],
          ['Bg7', 'Der Läufer steht auf der langen Schräge. Er wirkt, sobald der Springer auf f6 zieht.'],
          ['e4', 'Weiß hat drei Bauern in der Mitte.'],
          ['d6', 'Du verhinderst e5 und bereitest deinen eigenen Vorstoß vor.'],
          ['Nf3', 'Weiß entwickelt sich.'],
          ['O-O', 'Dein König steht hinter dem Läufer sicher.'],
          ['Be2', 'Weiß bereitet die Rochade vor.'],
          ['e5', 'Jetzt schlägst du in der Mitte zu. Schlägt Weiß zweimal auf e5, bekommst du den Bauern auf e4.'],
          ['O-O', 'Weiß rochiert.'],
          ['Nc6', 'Du greifst d4 an und lockst den Bauern nach d5.'],
          ['d5', 'Weiß schließt die Mitte.'],
          ['Ne7', 'Der Springer geht zum Königsflügel.'],
        ],
        danach: 'Zieh den Springer von f6 weg und spiel f5. Dann rollt dein Angriff gegen den weißen König.',
      },
    ],
  },
  {
    id: 'nimzo', name: 'Nimzowitsch-Indische Verteidigung', farbe: 'b', kurz: 'Gegen 1. d4: mit einer Fesselung um das Feld e4 kämpfen.',
    linien: [
      {
        titel: 'Weiß spielt e3',
        zuege: [
          ['d4', 'Weiß besetzt die Mitte.'],
          ['Nf6', 'Du kontrollierst e4.'],
          ['c4', 'Weiß gewinnt Raum.'],
          ['e6', 'Der Läufer auf f8 bekommt freie Bahn.'],
          ['Nc3', 'Weiß will e4 spielen.'],
          ['Bb4', 'Du fesselst den Springer. So kann er e4 nicht mehr unterstützen.'],
          ['e3', 'Weiß macht den Läufer auf f1 frei.'],
          ['O-O', 'Dein König steht sicher.'],
          ['Bd3', 'Der Läufer schaut auf h7 und e4.'],
          ['d5', 'Du besetzt die Mitte und sperrst e4.'],
        ],
        danach: 'Spiel c5 und tausche auf c3, wenn Weiß dadurch schwache Doppelbauern bekommt.',
      },
    ],
  },
]

/** Alle Schritte einer Linie, auch die gemeinsamen mit der ersten. */
export function schritte(k: Kurs, linie: number): Schritt[] {
  const l = k.linien[linie]
  return l.ab ? [...k.linien[0].zuege.slice(0, l.ab), ...l.zuege] : l.zuege
}

export function zuegeDer(k: Kurs, linie: number): Move[] {
  const spiel = new Chess()
  return schritte(k, linie).map(([san]) => spiel.move(san))
}

export const kennungDer = (k: Kurs, linie: number) => `${k.id}:${linie}`

/** Alle Varianten zusammen. */
export const LINIEN = KURSE.reduce((n, k) => n + k.linien.length, 0)
