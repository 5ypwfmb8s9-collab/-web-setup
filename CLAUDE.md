# Projektregeln – Zentrum (Schach-Lern-App)

- Sprache der App und aller Texte: **Deutsch**. Code-Kommentare ebenfalls Deutsch.
- Ziel: Anfänger lernen, wie starke Spieler denken. Lernen ist wichtiger als Spielen.
- Stack: React, TypeScript, Vite, Tailwind. Installierbar als PWA. Mobile first, ab 360 px.
- Alle Schachregeln laufen über **chess.js**. Keine eigene Zuglogik.
- Engine: npm-Paket `stockfish`, **ausschließlich im Web Worker**. Immer dabei ist `lite-single`,
  auf Wunsch lädt der Nutzer `single` mit dem großen Netz nach.
  Vorschläge und Bewertungen rechnen immer in voller Stärke in einer eigenen Instanz, nie mit dem
  `Skill Level` des Gegners.
  Die Oberfläche darf nie auf die Engine warten. Alte Berechnungen werden bei neuem Zug,
  Zurücknehmen oder Neustart abgebrochen.
- Coach-Texte müssen aus der echten Stellung und den Stockfish-Daten berechnet sein.
  Keine frei erfundenen Aussagen über das Brett.
- Texte von Claude (`src/ki`) sind freiwillig. Claude bekommt nur berechnete Fakten, und jeder Text wird vor
  dem Anzeigen an der Stellung geprüft. Ohne Schlüssel, ohne Netz oder bei Fehlern bleibt der eigene Coach.
- **Kein API-Schlüssel im Repo, im Code oder im Build.** Der Nutzer trägt seinen eigenen in der App ein.
- Keine Attrappen: Jeder Button muss funktionieren.
- Kein Backend. Fortschritt und Partien lokal in IndexedDB.
- Puzzle-Daten nur aus der offenen Lichess-Datenbank, Lizenz vorher prüfen und in der README nennen.
- Stockfish steht unter GPLv3. Lizenz (`LICENSE`) und Quellenangabe (`NOTICE.md`, `README.md`) pflegen.
- Tests: Vitest für Logik (Sonderzüge, Spielende, Coach, Lektionen und Aufgaben auf legale Lösungen),
  Playwright für Desktop und Handy (Partie, KI-Antwort, illegaler Zug, Zug zurück, Lernmodus, Lektion)
  und für den fertigen Build (offline, neue Fassung, großes Netz).
- Ein Test, der fehlschlägt, wird geklärt und nicht entfernt.
- Vor jedem Commit muss `npm run pruefen` grün sein (Lint, Unit-Tests, Build).
- Kleine, verständliche Commits auf Deutsch.
- Nichts öffentlich machen (GitHub Pages) ohne ausdrückliche Freigabe.

## Aufgabenverteilung

Qualität geht vor Kosten. Was ein Werkzeug sicher prüft, prüft kein Modell.

| Aufgabe | Wer | Prüfung |
|---|---|---|
| Einfach: README, Kommentare, Beschriftungen, Umbenennen, Testdaten | Agent `helfer` | `npm run pruefen`, Hauptsitzung liest den Diff |
| Mittel: neue Tests, kleine Umbauten in einem Ordner | Hauptsitzung oder `helfer` mit genauem Auftrag | dazu passende Browsertests |
| Komplex: Architektur, Oberfläche, neue Funktionen | Hauptsitzung | dazu passende Browsertests |
| Kritisch: `src/coach`, `src/engine`, `src/partie/steuerung.ts`, `src/speicher`, `src/ki`, `public/sw.js`, `vite.config.ts`, `.github` | Hauptsitzung | dazu Agent `pruefer` und alle Browsertests |

- Einen Agenten nur starten, wenn der Auftrag mehrere Dateien betrifft. Kleine Änderungen gehen direkt schneller.
- Kein Agent committet, pusht oder ändert Tests, damit sie grün werden.
- Browsertests gezielt: `npx playwright test <datei> --project handy --trace off --reporter=line`. Alle laufen auf GitHub.
- Externe KI-Dienste und neue Pakete nur nach Freigabe des Nutzers.
- Dateien ausschnittsweise lesen, Ausgaben kürzen, Bekanntes nicht noch einmal prüfen.
