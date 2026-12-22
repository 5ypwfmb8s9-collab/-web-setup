# Quellen und Lizenzen

- **Stockfish** (Schach-Engine), Paket `stockfish` (npm), Variante `lite-single`.
  Lizenz: GPL-3.0. Den vollständigen Lizenztext finden Sie in [LICENSE](LICENSE).
  Quelle: https://stockfishchess.org und https://github.com/nmrugg/stockfish.js
- **chess.js**: BSD-2-Clause. Regelengine.
- **React, Vite, Tailwind CSS**: jeweils MIT-Lizenz.
- **Lichess-Puzzle-Datenbank** (`lichess_db_puzzle.csv.zst`, https://database.lichess.org):
  Lizenz CC0 (gemeinfrei). Die Taktik-Aufgaben in `src/taktik/puzzles.json` stammen daraus.
  Die Auswahl erfolgt mit `scripts/build_puzzles.py`. Die vollständige Datenbank liegt nicht im Repository.
- **Schachfiguren** (`public/pieces/`): Grafiken „Chess Pieces“ von Cburnett, Wikimedia Commons.
  Lizenz: Creative Commons Attribution-ShareAlike 3.0 (CC BY-SA 3.0). Die Dateien sind umbenannt
  (`wk.svg` = weißer König usw.). Quelle: https://commons.wikimedia.org/wiki/File:Chess_klt45.svg
  Hinweis: Die Grafiken stehen unter CC BY-SA 3.0 und nicht unter der GPLv3 des Projekts.
