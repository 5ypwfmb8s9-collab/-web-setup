# Projektregeln – Zentrum (Schach-Lern-App)

- Sprache der App und aller Texte: **Deutsch**. Code-Kommentare ebenfalls Deutsch.
- Ziel: Anfänger lernen, wie starke Spieler denken. Lernen ist wichtiger als Spielen.
- Stack: React, TypeScript, Vite, Tailwind. Installierbar als PWA. Mobile first, ab 360 px.
- Alle Schachregeln laufen über **chess.js**. Keine eigene Zuglogik.
- Engine: npm-Paket `stockfish`, Variante `lite-single`, **ausschließlich im Web Worker**.
  Die Oberfläche darf nie auf die Engine warten. Alte Berechnungen werden bei neuem Zug,
  Zurücknehmen oder Neustart abgebrochen.
- Coach-Texte müssen aus der echten Stellung und den Stockfish-Daten berechnet sein.
  Keine frei erfundenen Aussagen über das Brett.
- Keine Attrappen: Jeder Button muss funktionieren.
- Kein Backend. Fortschritt und Partien lokal in IndexedDB.
- Puzzle-Daten nur aus der offenen Lichess-Datenbank, Lizenz vorher prüfen und in der README nennen.
- Stockfish steht unter GPLv3. Lizenz (`LICENSE`) und Quellenangabe (`NOTICE.md`, `README.md`) pflegen.
- Tests: Vitest für Logik (Sonderzüge, Spielende, Coach, Lektionen und Aufgaben auf legale Lösungen),
  Playwright für Desktop und Handy (Partie, KI-Antwort, illegaler Zug, Zug zurück, Lernmodus, Lektion).
- Vor jedem Commit: `npm run lint`, `npm test`, `npm run build` müssen grün sein.
- Kleine, verständliche Commits auf Deutsch.
- Nichts öffentlich machen (GitHub Pages) ohne ausdrückliche Freigabe.
