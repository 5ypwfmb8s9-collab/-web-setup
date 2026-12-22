# Zentrum – Schach lernen wie starke Spieler denken

Zentrum ist eine Schach-Lern-App für Anfänger. Sie spielen Weiß gegen Stockfish und lernen dabei
Zentrum, Entwicklung, schwache Felder, Bauernstruktur, Pläne und Angriffe. Lernen steht vor Spielen.

**Status:** Phase 7 (Installation als App, Offline-Betrieb). Partie mit acht Spielstärken, Coach, Felder-Ansicht, Lernmodus, 20 Lektionen, Taktik-Aufgaben, Partie-Analyse und Fortschritt.

Taktik-Aufgaben stammen aus der Lichess-Puzzle-Datenbank (Lizenz CC0). Quellen stehen in [NOTICE.md](NOTICE.md).

## Technik

- React, TypeScript, Vite, Tailwind CSS
- chess.js für alle Regeln
- Stockfish (npm-Paket `stockfish`, Variante `lite-single`) im Web Worker
- Kein Backend: Fortschritt und Partien lokal in IndexedDB
- Mobile first, ab 360 px Breite, später installierbar als PWA

## Entwicklung

Voraussetzung: Node.js 22 oder neuer.

```bash
cd schachtrainer
npm install
npm run dev        # lokaler Server
npm run lint       # Prüfung mit oxlint
npm test           # Vitest
npm run build      # Typprüfung und Produktions-Build
```

## Ordnerstruktur

Die Projektregeln stehen in [CLAUDE.md](CLAUDE.md). Quellen und Lizenzen stehen in [NOTICE.md](NOTICE.md).

## Als App installieren

Die Seite läuft als PWA. Im Browser unter „Zum Home-Bildschirm“ (iPhone, Safari) oder „App installieren“ (Android, Chrome) hinzufügen. Danach startet sie wie eine App, auch ohne Netz. Die Schach-Engine ist mit gespeichert.

## Lizenz

Dieses Projekt steht unter der **GNU General Public License v3.0**, siehe [LICENSE](LICENSE).
Stockfish steht ebenfalls unter GPLv3. Details und Quellen: [NOTICE.md](NOTICE.md).

## Tests

```bash
npm test           # Vitest: Regeln, UCI-Ausgabe, Coach
npm run test:e2e   # Playwright: Partie, KI-Antwort, illegaler Zug (Desktop und Handy)
```
