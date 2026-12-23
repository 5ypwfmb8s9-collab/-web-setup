#!/usr/bin/env python3
"""
Wählt Taktik-Aufgaben aus der offenen Lichess-Puzzle-Datenbank (Lizenz CC0) aus.
Aufruf: python3 scripts/build_puzzles.py <lichess_db_puzzle.csv.zst> <ausgabe.json>

Für jedes Thema und jeden Wertungsbereich (Schritte von 200) werden die beliebtesten
Aufgaben übernommen. So findet die App für jede Spielstärke etwas Passendes.
Zusätzlich gibt es einen Vorrat für die „Aufgabe des Tages“.
Die Datenbank liegt nicht im Repo, nur die ausgewählten Aufgaben.

Format je Aufgabe: [id, fen, "züge in UCI", wertung, wie oft gespielt, "themen", 1 = Tagesaufgabe]
"""
import csv
import hashlib
import heapq
import io
import json
import sys
from collections import defaultdict

import zstandard

THEMEN = [
    'opening', 'middlegame', 'endgame',
    'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece', 'trappedPiece',
    'deflection', 'attraction', 'capturingDefender', 'sacrifice', 'quietMove', 'intermezzo', 'defensiveMove',
    'mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate',
    'promotion', 'advancedPawn', 'enPassant',
]
THEMEN_MENGE = set(THEMEN)
JE_BEREICH = 35
BEREICH = 200
VON, BIS = 400, 2400
TAGESAUFGABEN = 400


def main(quelle: str, ziel: str) -> None:
    # Pro Thema und Bereich nur die besten Kandidaten behalten (kleiner Heap statt langer Listen).
    beste: dict[tuple[str, int], list] = defaultdict(list)
    tag: list = []
    gesehen = 0
    with open(quelle, 'rb') as roh:
        leser = zstandard.ZstdDecompressor().stream_reader(roh)
        text = io.TextIOWrapper(leser, encoding='utf-8', newline='')
        zeilen = csv.reader(text)
        kopf = next(zeilen)
        assert kopf[:8] == ['PuzzleId', 'FEN', 'Moves', 'Rating', 'RatingDeviation', 'Popularity', 'NbPlays', 'Themes']
        for z in zeilen:
            gesehen += 1
            beliebt = int(z[5])
            gespielt = int(z[6])
            if beliebt < 88 or gespielt < 1500 or int(z[4]) > 90:
                continue
            wertung = int(z[3])
            if not VON <= wertung < BIS:
                continue
            themen = [t for t in z[7].split() if t in THEMEN_MENGE]
            if not themen:
                continue
            eintrag = (beliebt, gespielt, z[0], z[1], z[2], wertung, ' '.join(themen))
            for t in themen:
                h = beste[(t, wertung // BEREICH)]
                if len(h) < JE_BEREICH:
                    heapq.heappush(h, eintrag)
                elif eintrag > h[0]:
                    heapq.heapreplace(h, eintrag)
            if beliebt >= 94 and gespielt >= 10_000 and 1000 <= wertung < 1800:
                # Feste, aber gut gemischte Reihenfolge über einen Hash der Aufgaben-ID
                rang = hashlib.sha1(z[0].encode()).hexdigest()
                tag.append((rang, eintrag))
    tag.sort()
    ausgabe: dict[str, list] = {}
    for liste in beste.values():
        for (_, gespielt, pid, fen, zuege, wertung, themen) in liste:
            ausgabe[pid] = [pid, fen, zuege, wertung, gespielt, themen, 0]
    for _, (_, gespielt, pid, fen, zuege, wertung, themen) in tag[:TAGESAUFGABEN]:
        ausgabe[pid] = [pid, fen, zuege, wertung, gespielt, themen, 1]
    raetsel = sorted(ausgabe.values(), key=lambda r: (r[3], r[0]))
    with open(ziel, 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in raetsel) + '\n]\n')
    zaehler = {t: sum(t in r[5].split() for r in raetsel) for t in THEMEN}
    print(f'{gesehen} Zeilen gelesen, {len(raetsel)} Aufgaben geschrieben, {sum(r[6] for r in raetsel)} Tagesaufgaben')
    print(zaehler)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
