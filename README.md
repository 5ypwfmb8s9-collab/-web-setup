# Zentrum – Schach lernen wie starke Spieler denken

Zentrum ist eine Schach-Lern-App für Anfänger. Du spielst gegen Stockfish, und ein Coach erklärt dir nach
jedem Zug, welche Idee dahintersteckt, warum ein anderer Zug besser war und wie es weitergehen kann.
Lernen steht vor Spielen.

**Öffnen:** https://5ypwfmb8s9-collab.github.io/-web-setup/

## Was die App kann

- **Partie** auf einer eigenen Vollbild-Seite: acht Spielstärken, Weiß oder Schwarz, Ziehen oder Antippen,
  gleitende Figuren, echte Töne für Figuren und Signale (mehrere Klänge zur Wahl), Vibration, Zug zurück,
  Weiterspielen ab jeder früheren Stellung, PGN-Export.
- **Coach:** bewertet jeden Zug in elf Kategorien und erklärt ihn. Das Zeichen steht an deiner Figur, bevor Stockfish
  antwortet. „Dein Plan“ zeigt, wohin es geht und warum, die drei besten Züge mit ihrer Fortsetzung auf dem Brett und
  was der Gegner vorhat.
- **Zeichnen:** Pfeile und Felder auf jedem Brett, am Handy durch doppeltes Tippen (beim
  zweiten Mal ziehen gibt einen Pfeil) oder mit dem Stift, mit der Maus wie bei chess.com.
- **Lernmodus:** stellt vor jedem Zug eine Frage und gibt Tipps in drei Stufen.
- **Felder-Ansicht:** schwache Felder, Außenposten, offene Diagonalen, gute und schlechte Läufer, Zentrum.
- **21 Lektionen** mit einem Beispiel auf dem Brett und Aufgaben zum Mitspielen.
- **100 Level** auf einem Weg aus Brettfeldern durch zehn Welten, vom Matt in einem Zug bis zu stillen Zügen. Jedes
  Level hat drei Sterne, ein Fehler oder ein Tipp kostet einen. Die Prüfung am Ende jeder Welt ist immer offen: Wer
  schon mehr kann, überspringt damit die Level davor.
- **24.489 Taktikaufgaben** nach Themen, Mattbildern, Endspielen und nach 104 Eröffnungen, passend zu deiner Wertung,
  dazu Aufgabe des Tages und Aufgaben-Sturm.
- **Matt gemischt:** über 30.000 Matts in einem einzigen Thema, alle Mattbilder und Matt in 1 bis 5 durcheinander. Nach
  dem Lösen steht da, welche Figuren zusammen matt gesetzt haben und was jede davon tut, mit Pfeilen auf dem Brett.
- **Matt vorbereiten:** 727 eigene Aufgaben aus dem Mittelspiel, in denen erst ein ruhiger Zug Matt droht. Drei Zahlen
  zeigen, woran man solche Angriffe erkennt: Zielfelder, Fluchtfelder und Angreifer. Antippen zeigt sie auf dem Brett.
  Ein Fehlversuch sagt, was ihm zum Matt fehlt, zum Beispiel „Dh6 droht Dxg7 matt, aber der Bauer schlägt auf h6.“
- **Matt aufbauen:** 607 Stellungen aus echten Partien, in denen die Figuren für ein Matt erst noch zusammenkommen
  müssen. Fünf Übungen kommen gemischt: Welche Figur fehlt? Wohin gehört sie? Was kommt zuerst? Droht jetzt Matt? Lohnt
  sich der Aufbau? Nach jedem Zug steht da, was deine Figur vorher nicht konnte. Je mehr gelingt, desto weniger wird
  verraten. Aufbauten über mehrere Züge sind mit Turm und Springer selten, davon gibt es bisher nur sieben.
- **1.715 weitere eigene Aufgaben**, in echten Partien gefunden und von Stockfish nachgerechnet. Ihre Schwierigkeit ist
  geschätzt, deshalb ändern sie deine Wertung nicht.
- **Strategie:** ruhige Stellungen aus echten Partien. Plan erkennen, passenden Zug finden, Fortsetzung ansehen.
- **Meine Fehler:** Fehler gegen Stockfish werden gemerkt, nach Art gezählt und in wachsenden Abständen wieder vorgelegt.
- **51 Eröffnungskurse mit 134 Varianten** ab der Grundstellung, jeder Zug mit Begründung, erst mit Pfeilen und dann
  aus dem Kopf. Danach spielst du von dort gegen Stockfish weiter.
- **863 Eröffnungen zum Nachschlagen und Üben:** nach Namen oder Zügen suchen, Ideen für beide Seiten lesen und Zug
  für Zug erkunden, was in echten Partien gespielt wird und was davon schwach ist. Was du mit dem Herz merkst, steht oben.
- **Elo nach jeder Partie:** geschätzt aus deinen Zügen, geeicht an 19.122 Spielerpartien von Lichess. Züge, die der Coach
  vorher gezeigt hat, zählen nicht. Eine einzelne Partie kann um 400 Punkte danebenliegen, der Schnitt aus zehn um etwa 200.
- **Partie-Analyse:** Kurve, Genauigkeit und die drei wichtigsten Fehler als Übung. Dazu die Stellungen, in denen du
  einen Königsangriff hättest aufbauen können oder zu früh angegriffen hast. Sie kommen später in „Matt aufbauen“ vor.
- **Fortschritt:** Tagesserie, Wertung, Stärken und Schwächen, Vorschlag für die nächste Übung.
- **Bewegung, die antwortet:** Figuren ziehen einen weichen Schweif hinter sich her und neigen sich beim Ziehen, je
  schneller, desto mehr. Menüs wachsen aus ihrem Knopf, und was sich nicht zurückholen lässt, hält man gedrückt. Im
  Leerlauf bewegt sich nichts. Mit „Bewegung reduzieren“ am Gerät bleibt alles ruhig.
- **Tagesziel und Aufstellung:** Mit sechs Übungen am Tag läuft ein Bauer bis zur Dame. 16 größere Ziele stellen nach
  und nach deine weißen Figuren auf.

## Als App installieren

- **iPhone:** Seite in Safari öffnen, „Teilen“, „Zum Home-Bildschirm“.
- **Android:** in Chrome „App installieren“.

Danach läuft alles auch ohne Internet, nur die Erklärungen von Claude brauchen eine Verbindung.
Eine neue Fassung kommt beim nächsten Öffnen von selbst an.

## Stockfish

Alle Vorschläge und Bewertungen berechnet Stockfish 19 in voller Stärke, getrennt vom gedrosselten Gegner.

- Die kleine Fassung (Netz mit 2 MB) ist immer dabei.
- Die große Fassung (Netz mit 95 MB) lädst du auf Wunsch in den Einstellungen unter „Stockfish“. Sie bleibt auf dem
  Gerät. Bis sie bereit ist, rechnet die kleine. Startet sie auf einem Gerät nicht, bleibt es dabei.
- Damit das Handy kühl bleibt, hört Stockfish auf, sobald der beste Zug feststeht, meist nach etwa einer Sekunde.
  Länger rechnen bringt kaum bessere Züge, nur öfter einen anderen gleich guten. Ein Vorschlag, der schon zu sehen ist,
  weicht deshalb nur einem klar besseren. Die Regeln stehen in `src/partie/vorschlag.ts`, die Rechenzeit ist einstellbar.

GitHub Pages erlaubt die Seitenköpfe nicht, die Stockfish für mehrere Prozessorkerne braucht. Deshalb rechnet
die App auf einem Kern.

## Erklärungen von Claude (freiwillig)

Ohne weitere Einrichtung schreibt die App ihre Erklärungen selbst. Wer möchte, lässt sie von Claude schreiben:

1. In der [Claude Console](https://platform.claude.com) einen API-Schlüssel anlegen und dort ein Ausgabenlimit setzen.
2. In der App im Profil über das Zahnrad die Einstellungen öffnen und unter „Erklärungen von Claude“ eintragen.

- Die Nutzung kostet Geld und ist getrennt von einem Claude-Abo. Die App zählt mit, was sie verbraucht hat.
- Der Schlüssel liegt nur auf dem Gerät und geht nur an Anthropic. **Er gehört nie in dieses Repository.**
- Claude bekommt die Züge, die Stellung und die Werte von Stockfish, sonst nichts.
- Jeder Satz wird mit der Stellung verglichen. Passt er nicht, bleibt die eigene Erklärung der App stehen.

## Entwicklung

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install
npm run dev        # lokaler Server
npm run lint       # Prüfung mit oxlint
npm test           # Unit-Tests mit Vitest
npm run build      # Typprüfung und fertiger Build in dist/
npm run pruefen    # Lint, Unit-Tests und Build zugleich, zeigt nur Fehler
npm run verbrauch  # Claude-Verbrauch der Sitzungen auf diesem Rechner, je Modell
npm run test:e2e   # Browsertests mit Playwright: Desktop, Handy und fertiger Build
```

| Ordner | Inhalt |
| --- | --- |
| `src/seiten` | die einzelnen Seiten |
| `src/partie` | laufende Partie, Coach-Bereich, nächste Züge |
| `src/brett` | Brett, Figuren, Zugsymbole |
| `src/coach` | Einstufung der Züge und die Texte aus Stellung und Stockfish-Daten |
| `src/ki` | Erklärungen von Claude und ihre Prüfung an der Stellung |
| `src/engine` | Stockfish im Web Worker, Netze, Spielstärken |
| `src/taktik`, `src/strategie` | Aufgaben, Wertung, Auswahl |
| `src/aufbau` | „Matt aufbauen“: Mattdrohungen und Abwehr, Wirkung eines Zuges, Übungen, Suche in eigenen Partien |
| `src/fehler` | Gedächtnis für eigene Fehler |
| `src/level` | Level-Pfad: Welten, Weg, Freischalten, Aufgaben der Level |
| `src/eroeffnung` | Eröffnungsbuch, Kurse, Verzeichnis und die Ideen dazu |
| `src/lektionen`, `src/lernen` | Lektionen, Felder-Ansicht, Lernfragen |
| `src/analyse`, `src/fortschritt` | Partie-Analyse und Statistik |
| `src/bausteine`, `src/ton`, `src/haptik`, `src/speicher` | Oberfläche, Töne, Vibration, IndexedDB |
| `e2e` | Browsertests |

Technik: React, TypeScript, Vite, Tailwind CSS, chess.js für alle Regeln. Es gibt keinen Server: Partien und
Fortschritt liegen in IndexedDB auf dem Gerät. Reißt die Verbindung dorthin ab, wie es auf dem iPhone im Hintergrund
vorkommt, öffnet die App eine neue. Bis die Datenbank bestätigt hat, liegt alles zusätzlich im localStorage, nur der
Claude-Schlüssel nie. In den Einstellungen gibt es unter „Fortschritt mitnehmen“ den ganzen Stand
als Datei für ein anderes Gerät.
Die Projektregeln stehen in [CLAUDE.md](CLAUDE.md).

Die Tests zu Claude benutzen eine nachgestellte Schnittstelle. Sie prüfen, was die App sendet und wie sie
Antworten behandelt, nicht die Güte der Texte.

### Daten neu berechnen

Die Daten der App liegen fertig im Repository. Neu berechnen muss man sie nur, wenn sich an der Auswahl etwas ändern
soll. Die Skripte brauchen Dateien von https://database.lichess.org und die Eröffnungsliste
https://github.com/lichess-org/chess-openings. Wie sie aufgerufen werden, steht jeweils am Anfang der Datei.

| Skript | Ergebnis |
| --- | --- |
| `scripts/aufgaben.mjs` | Taktikaufgaben aus der Aufgaben-Datenbank (`src/taktik/aufgaben.json`) |
| `scripts/matts.mjs` | weitere Matts für „Matt gemischt“, bunt nach Länge, Mattbild und beteiligten Figuren (`src/taktik/matts.json`) |
| `scripts/eigene_aufgaben.mjs` | sucht eigene Aufgaben in echten Partien, Stockfish prüft jede Lösung (`src/taktik/eigene.json`) |
| `scripts/angriffe.mjs` | sucht in echten Partien Matts, die ein ruhiger Zug vorbereitet, und misst, woran man sie erkennt (`src/taktik/angriffe.json`) |
| `scripts/aufbau.mjs` | geht in echten Partien bis zu fünf Züge vor die Mattdrohung zurück, Stockfish prüft dort jeden Zug (`src/aufbau/aufgaben.json`) |
| `scripts/motive.mjs` | erkennt das Motiv einer Aufgabe und schätzt ihre Schwierigkeit, gemessen an den Aufgaben von Lichess |
| `scripts/level.mjs` | wählt für jedes Level die passenden Taktikaufgaben aus (`src/level/level.json`) |
| `scripts/verzeichnis.mjs` | alle Eröffnungen und die üblichen Züge, gezählt in echten Partien, mit Stockfish geprüft |
| `scripts/figuren.mjs` | zeichnet die zwölf Schachfiguren (`public/pieces`) |
| `scripts/eroeffnungen.mjs` | Eröffnungsbuch für den Coach (`src/eroeffnung/buch.json`) |
| `scripts/kurse_pruefen.mjs` | prüft jeden Zug der Eröffnungskurse mit Stockfish |
| `scripts/elo.mjs` | eicht die Elo-Einschätzung an bewerteten Partien von Lichess und zeigt, wie genau sie ist |
| `scripts/stellungen.mjs` | ruhige Stellungen für das Strategie-Training |
| `scripts/startbilder.mjs` | Startbilder fürs iPhone aus dem App-Symbol (`public/startbild`), trägt sie in `index.html` ein |

## Veröffentlichung

Jeder Push auf `claude/schachtrainer-zentrum` prüft und baut die App. Erst wenn auch alle Browsertests
bestanden sind, geht sie auf GitHub Pages online (`.github/workflows/schachtrainer.yml`).

## Lizenz

Dieses Projekt steht unter der **GNU General Public License v3.0**, siehe [LICENSE](LICENSE), ebenso Stockfish.
Taktikaufgaben, Partien und Eröffnungsnamen stammen aus den offenen [Datenbanken von Lichess](https://database.lichess.org) (CC0).
Alle Quellen und Lizenzen: [NOTICE.md](NOTICE.md).
