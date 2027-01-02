# Quellen und Lizenzen

- **Stockfish 19** (Schach-Engine), npm-Paket `stockfish` von Nathan Rugg, unverändert übernommen.
  Varianten `lite-single` (immer dabei) und `single` (großes Netz, nur auf Wunsch).
  Lizenz: GPL-3.0, Text in [LICENSE](LICENSE) und in der fertigen App unter `engine/Copying.txt`.
  Quellen: https://stockfishchess.org und https://github.com/nmrugg/stockfish.js
- **Lichess-Puzzle-Datenbank** (`lichess_db_puzzle.csv.zst`, https://database.lichess.org/#puzzles):
  Lizenz CC0 (gemeinfrei). Die Taktikaufgaben in `src/taktik/aufgaben.json` und `src/taktik/matts.json` stammen daraus.
  Die Auswahl treffen `scripts/aufgaben.mjs` und `scripts/matts.mjs`. Namen von Mattbildern, die in der Schlussstellung
  nicht zu sehen sind, lassen sie weg. Die vollständige Datenbank liegt nicht im Repository.
- **Lichess-Partien** (`lichess_db_standard_rated_2016-03.pgn.zst`, https://database.lichess.org/):
  Lizenz CC0 (gemeinfrei). Die Stellungen im Strategie-Training (`src/strategie/stellungen.json`) stammen aus
  Partien vom März 2016. `scripts/stellungen.mjs` wählt sie aus, die Varianten hat Stockfish 19 berechnet.
  In 348.619 dieser Partien zählt `scripts/verzeichnis.mjs`, wie oft jede Eröffnung und jeder Zug gespielt wird
  (`src/eroeffnung/verzeichnis.json`, `src/eroeffnung/zuege.json`). Schwache Züge hat Stockfish 19 markiert.
  Aus denselben Partien stammen die eigenen Taktikaufgaben (`src/taktik/eigene.json`). `scripts/eigene_aufgaben.mjs`
  hat sie gefunden, Lösungen, Motive und Schwierigkeit sind selbst berechnet und nicht von Lichess.
  Für die Aufgaben „Matt vorbereiten“ (`src/taktik/angriffe.json`) und die Stellungen in Lektion 21 hat
  `scripts/angriffe.mjs` auch den Anfang der Dateien von April bis Juni 2016 durchsucht und nachgerechnet.
  Aus Partien von März bis Juni 2016 stammen auch die Stellungen für „Matt aufbauen“ (`src/aufbau/aufgaben.json`).
  `scripts/aufbau.mjs` hat sie gefunden, die Züge und Gewinnchancen darin hat Stockfish 19 berechnet.
- **Eröffnungsnamen** (`src/eroeffnung/buch.json`, `src/eroeffnung/verzeichnis.json`): Sammlung „chess-openings“ von Lichess,
  https://github.com/lichess-org/chess-openings. Lizenz CC0 (gemeinfrei). `scripts/eroeffnungen.mjs`
  rechnet daraus das Eröffnungsbuch der App, `scripts/eroeffnungsnamen.mjs` überträgt die Namen ins Deutsche.
- **Schachfiguren** (`public/pieces/`): eigene Zeichnung im klassischen Turnierstil, erzeugt mit `scripts/figuren.mjs`.
  Sie stehen wie die App unter GPLv3.
- **App-Symbol** (`public/icon.svg`, `public/favicon.svg`, `public/icons/`): Bauer aus dem Satz „papercut“ von Nikolay
  Anzarov, https://nikoichu.itch.io/, Lizenz Creative Commons Attribution 4.0 (CC BY 4.0),
  https://creativecommons.org/licenses/by/4.0/deed.de. Übernommen aus https://github.com/lichess-org/lila. Geändert: Der
  weiche Schatten im SVG-Filter ist durch eine einfache Fläche ersetzt und der Rand ist etwas kräftiger.
- **Schriften** Jost (Copyright 2020 The Jost Project Authors) und Familjen Grotesk (The Familjen Grotesk
  Project Authors): SIL Open Font License 1.1. Der Lizenztext liegt in `public/schriften-lizenz.txt`.
- **chess.js** (Schachregeln): BSD-2-Clause.
- **Anthropic SDK** (`@anthropic-ai/sdk`, Verbindung zu Claude): Apache-2.0.
- **Lucide** (`lucide-react`, Symbole der Oberfläche): ISC.
- **React** (Oberfläche): MIT.
- Nur zum Bauen und Testen: **Vite, Tailwind CSS, Vitest** (MIT), **TypeScript, Playwright** (Apache-2.0).

Die Lizenztexte aller Pakete, die in der fertigen App stecken, schreibt der Build nach `lizenzen.txt`.

Die **Zugsymbole** (Brillant, Fehler, Patzer …, `src/coach/symbole.ts`) sind selbst gezeichnet und folgen der von
chess.com bekannten Farb- und Zeichensprache. Bilder oder Töne von chess.com sind nicht enthalten.

Die Töne der Figuren (`src/ton/figuren.wav`) sind aus Aufnahmen von freesound.org geschnitten, auf denen Figuren und
Steine auf ein Brett gesetzt werden. Alle sind gemeinfrei ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)):

- Schlag: Spielfigur, Aufnahme von zachrau, https://freesound.org/s/556387/
- Knacken: Go-Steine, Aufnahme von Hongsungbock, https://freesound.org/s/840425/
- Knistern: kleine Schachfiguren, Aufnahme von IENBA, https://freesound.org/s/849792/

Geschnitten, im Klang leicht angepasst und vom Nachhall befreit mit `scripts/figurentoene.py`.

Die Signale wie „richtig“ oder „gewonnen“ (`src/ton/signale-*.mp3`) sind aus einzelnen Tönen echter Instrumente gespielt:
Handklangstäbe, Vibrafon, Glockenspiel, Röhrenglockenspiel, Marimba, Xylofon, Holzblock, Flügel und Harfe. Die Aufnahmen
stammen aus der **Versilian Community Sample Library** von Versilian Studios, https://github.com/sgossner/VCSL, ebenfalls
gemeinfrei ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). Zusammengesetzt mit `scripts/signaltoene.py`.

Das Klopfen auf dem iPhone (`src/haptik/haptik.ts`) nutzt das Verfahren und die Maße aus **ios-haptics** 3.4.0,
https://github.com/tijnjh/ios-haptics, unter dieser Lizenz:

> MIT License Copyright (c) 2025 tijn
>
> Permission is hereby granted, free of
> charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without
> restriction, including without limitation the rights to use, copy, modify, merge,
> publish, distribute, sublicense, and/or sell copies of the Software, and to
> permit persons to whom the Software is furnished to do so, subject to the
> following conditions:
>
> The above copyright notice and this permission notice
> (including the next paragraph) shall be included in all copies or substantial
> portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF
> ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
> MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
> EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR
> OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
> FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
> THE SOFTWARE.
