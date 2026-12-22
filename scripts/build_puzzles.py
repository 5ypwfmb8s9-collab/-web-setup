#!/usr/bin/env python3
"""
Wählt Taktik-Aufgaben aus der offenen Lichess-Puzzle-Datenbank (Lizenz CC0) aus.
Aufruf: python3 scripts/build_puzzles.py <lichess_db_puzzle.csv.zst> <ausgabe.json>

Pro Thema und Schwierigkeitsstufe werden die beliebtesten Aufgaben übernommen.
Die Datenbank liegt nicht im Repo, nur die ausgewählten Aufgaben.
"""
import csv
import io
import json
import sys
from collections import defaultdict

import zstandard

THEMEN = ['fork', 'pin', 'skewer', 'discoveredAttack', 'mateIn1', 'mateIn2']
JE_STUFE = 15
STUFEN = [('leicht', 0, 1200), ('mittel', 1200, 1600), ('schwer', 1600, 10_000)]


def stufe(wertung: int) -> str | None:
    for name, unten, oben in STUFEN:
        if unten <= wertung < oben:
            return name
    return None


def main(quelle: str, ziel: str) -> None:
    gewaehlt: dict[tuple[str, str], list] = defaultdict(list)
    gesehen = 0
    with open(quelle, 'rb') as roh:
        leser = zstandard.ZstdDecompressor().stream_reader(roh)
        text = io.TextIOWrapper(leser, encoding='utf-8', newline='')
        for zeile in csv.DictReader(text):
            gesehen += 1
            wertung = int(zeile['Rating'])
            st = stufe(wertung)
            if st is None:
                continue
            popularitaet = int(zeile['Popularity'])
            if popularitaet < 80 or int(zeile['NbPlays']) < 500:
                continue
            themen = zeile['Themes'].split()
            for thema in THEMEN:
                if thema in themen:
                    gewaehlt[(thema, st)].append((popularitaet, zeile))
    ausgabe = {}
    for (thema, st), liste in gewaehlt.items():
        liste.sort(key=lambda p: -p[0])
        for _, zeile in liste[:JE_STUFE]:
            ausgabe.setdefault(zeile['PuzzleId'], {
                'id': zeile['PuzzleId'],
                'fen': zeile['FEN'],
                'moves': zeile['Moves'].split(),
                'rating': int(zeile['Rating']),
                'themes': [],
            })['themes'].append(thema)
    raetsel = sorted(ausgabe.values(), key=lambda r: r['rating'])
    with open(ziel, 'w', encoding='utf-8') as f:
        json.dump(raetsel, f, ensure_ascii=False, indent=1)
    print(f'{gesehen} Zeilen gelesen, {len(raetsel)} Aufgaben geschrieben nach {ziel}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
