# Zentrum – Schach lernen wie starke Spieler denken

Zentrum ist eine Schach-Lern-App für Anfänger. Sie spielen Weiß gegen Stockfish und lernen dabei
Zentrum, Entwicklung, schwache Felder, Bauernstruktur, Pläne und Angriffe. Lernen steht vor Spielen.

**Status:** Phase 0, Grundgerüst. Die Startseite ist da, Brett und Engine folgen in Phase 1.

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

## Lizenz

Dieses Projekt steht unter der **GNU General Public License v3.0**, siehe [LICENSE](LICENSE).
Stockfish steht ebenfalls unter GPLv3. Details und Quellen: [NOTICE.md](NOTICE.md).
