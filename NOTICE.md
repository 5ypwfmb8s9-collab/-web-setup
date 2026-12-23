# Quellen und Lizenzen

- **Stockfish 19** (Schach-Engine), npm-Paket `stockfish` von Nathan Rugg, unverändert übernommen.
  Varianten `lite-single` (immer dabei) und `single` (großes Netz, nur auf Wunsch).
  Lizenz: GPL-3.0, Text in [LICENSE](LICENSE) und in der fertigen App unter `engine/Copying.txt`.
  Quellen: https://stockfishchess.org und https://github.com/nmrugg/stockfish.js
- **Lichess-Puzzle-Datenbank** (`lichess_db_puzzle.csv.zst`, https://database.lichess.org/#puzzles):
  Lizenz CC0 (gemeinfrei). Die Taktikaufgaben in `src/taktik/aufgaben.json` stammen daraus.
  Die Auswahl trifft `scripts/build_puzzles.py`. Die vollständige Datenbank liegt nicht im Repository.
- **Eröffnungsnamen** (`src/eroeffnung/buch.json`): Sammlung „chess-openings“ von Lichess,
  https://github.com/lichess-org/chess-openings. Lizenz CC0 (gemeinfrei). `scripts/eroeffnungen.mjs`
  rechnet daraus das Eröffnungsbuch der App, `scripts/eroeffnungsnamen.mjs` überträgt die Namen ins Deutsche.
- **Schachfiguren** (`public/pieces/`): Grafiken „Chess Pieces“ von Cburnett, Wikimedia Commons.
  Lizenz: Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0). Die Dateien sind umbenannt
  (`wk.svg` = weißer König usw.). Quelle: https://commons.wikimedia.org/wiki/File:Chess_klt45.svg
  Hinweis: Die Grafiken stehen unter CC BY-SA 3.0 und nicht unter der GPLv3 des Projekts.
- **chess.js** (Schachregeln): BSD-2-Clause.
- **Anthropic SDK** (`@anthropic-ai/sdk`, Verbindung zu Claude): Apache-2.0.
- **Lucide** (`lucide-react`, Symbole der Oberfläche): ISC.
- **React** (Oberfläche): MIT.
- Nur zum Bauen und Testen: **Vite, Tailwind CSS, Vitest** (MIT), **TypeScript, Playwright** (Apache-2.0).

Die Lizenztexte aller Pakete, die in der fertigen App stecken, schreibt der Build nach `lizenzen.txt`.

Die Töne erzeugt die App selbst (`src/ton`). Es sind keine fremden Aufnahmen dabei.
