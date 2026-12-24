#!/usr/bin/env python3
"""
Spielt die Signale (richtig, falsch, gewonnen …) mit echten Instrumenten und schreibt je Klang eine Tondatei.
Aufruf: python3 scripts/signaltoene.py <ordner der VCSL> src/ton     (braucht numpy und ffmpeg mit libmp3lame)

Jeder Ton ist die Aufnahme eines einzelnen Anschlags aus der Versilian Community Sample Library (CC0, siehe
NOTICE.md). Hier steht nur, welcher Ton wann und wie kräftig erklingt, wie auf einem Notenblatt. Kein Ton ist am
Computer erzeugt, nur etwas Raumklang kommt dazu.

Alle Dateien haben dieselben Fächer in der Reihenfolge von SIGNALE. Die Tabelle dazu steht in src/ton/signale.ts.
Davor sitzt ein kurzer Knack bei MARKE: MP3 schiebt alles um einige Millisekunden, je nach Gerät verschieden weit.
An dem Knack erkennt die App, wie weit.
"""
import os
import re
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

RATE = 44100
MARKE = 0.04
ANFANG = 0.12
STILLE = 0.06
# Name: Länge des Fachs in Sekunden, Lautheit in dB (siehe lautheit())
SIGNALE = {
    'richtig': (0.9, -21.5), 'falsch': (0.7, -21.5), 'geschafft': (1.3, -20), 'bonus': (0.9, -22), 'start': (1.0, -22),
    'sieg': (1.9, -18), 'niederlage': (1.8, -20), 'remis': (1.1, -22), 'unerlaubt': (0.3, -25), 'tick': (0.15, -28),
}
# Ordner, Dateiname, Halbtöne zwischen dem Namen der Datei und dem wirklichen Ton
ORTE = {
    'marimba': ('Idiophones/Struck Idiophones/Marimba', r'_(?P<ton>[A-G]#?\d)_(?P<kraft>soft|med|loud)_', 12),
    'xylofon': ('Idiophones/Struck Idiophones/Xylophone/Medium Mallets', r'_(?P<ton>[A-G]#?\d)_(?P<kraft>pp|ff)_', 12),
    'vibrafon': ('Idiophones/Struck Idiophones/Vibraphone/Soft Mallets', r'_(?P<ton>[A-G]#?\d)_(?P<kraft>v[12])_', 12),
    'glocken': ('Idiophones/Struck Idiophones/Glockenspiel', r'_(?P<kraft>soft|medium)_(?P<ton>[A-G]#?\d)_', 12),
    'harfe': ('Chordophones/Composite Chordophones/Concert Harp', r'_(?P<ton>[A-G]#?\d)_(?P<kraft>mf|f)\d', 0),
    'klavier': ('Chordophones/Zithers/Grand Piano, Steinway B/Sus', r'_(?P<ton>[A-G]#?\d)_(?P<kraft>vl[234])_', 0),
}
KRAFT = {'soft': 1, 'pp': 1, 'v1': 1, 'vl2': 1, 'med': 2, 'mf': 2, 'vl3': 2, 'loud': 3, 'medium': 3, 'ff': 3, 'v2': 3, 'f': 3, 'vl4': 3}
HOLZ = 'Idiophones/Struck Idiophones/Woodblock/wood_click_ff.wav'
NAMEN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

TICK = [(0, 'holz', '', 0, 0)]


def wirbel(noten: str, von: int, bis: int, abstand: float, laut: float) -> list:
    """Zwei Schlägel im Wechsel, von Hand nie ganz gleichmäßig, langsam leiser."""
    zufall = np.random.default_rng(4)
    paar = noten.split()
    anzahl = int((bis - von) / abstand)
    return [(von + i * abstand + zufall.normal(0, 3), 'marimba', paar[i % 2], laut - 9 * i / anzahl + zufall.normal(0, 0.8), 2 - i // 2 % 2)
            for i in range(anzahl)]


# Je Anschlag: wann (ms), Instrument, Töne, Lautstärke (dB), Kraft (1 bis 3), dazu bei Bedarf der Abstand der Töne
# eines Akkords und wann der Ton gedämpft wird (beides in ms).
KLAENGE = {
    'marimba': {
        'richtig': [(0, 'marimba', 'G5', -4, 3), (0, 'xylofon', 'G5', -14, 3), (92, 'marimba', 'C5 C6', -1, 3), (92, 'xylofon', 'C6', -10, 3),
                    (93, 'glocken', 'C7', -18, 3)],
        'falsch': [(0, 'marimba', 'D#4 D#5', -2, 3, 5, 95), (112, 'marimba', 'C4 C5', 0, 3, 4, 190)],
        'geschafft': [(0, 'marimba', 'C5', -5, 3), (74, 'marimba', 'G5', -4, 3), (74, 'xylofon', 'G5', -14, 3), (152, 'marimba', 'C6 E6', 0, 3, 7),
                      (152, 'xylofon', 'C6 E6', -11, 3, 7), (152, 'vibrafon', 'C5 E5 C6', -13, 3), (155, 'glocken', 'E7', -20, 3)],
        'bonus': [(0, 'marimba', 'E6', -4, 3), (0, 'xylofon', 'E6', -13, 3), (62, 'marimba', 'G6', 0, 3), (62, 'xylofon', 'G6', -10, 3),
                  (64, 'glocken', 'G7', -18, 3)],
        'start': [(0, 'marimba', 'C5', -2, 3), (128, 'marimba', 'G4 G5', 0, 3), (128, 'xylofon', 'G5', -13, 3), (128, 'vibrafon', 'G5', -16, 1)],
        'sieg': [(0, 'marimba', 'G4', -7, 3), (78, 'marimba', 'C5', -5, 3), (154, 'marimba', 'E5', -4, 3), (228, 'marimba', 'G5', -3, 3),
                 (300, 'marimba', 'C6', -2, 3), (300, 'xylofon', 'C6', -13, 3), (404, 'marimba', 'C4 G4 E5 C6 E6', 0, 3, 6),
                 (404, 'xylofon', 'C6 E6', -11, 3, 7), (404, 'vibrafon', 'C5 G5 C6 E6', -9, 3), (408, 'glocken', 'C7', -18, 3),
                 *wirbel('E6 C6', 490, 1060, 61, -8)],
        'niederlage': [(0, 'marimba', 'C5', -2, 2), (168, 'marimba', 'G4', -3, 2), (352, 'marimba', 'D#4 D#5', -4, 2),
                       (566, 'marimba', 'C4 D#4 G4 C5', -2, 2, 13), (566, 'vibrafon', 'C5 D#5', -17, 1)],
        'remis': [(0, 'marimba', 'C5 G5', 0, 3, 5), (205, 'marimba', 'C5 G5', -1, 3, 7)],
        'unerlaubt': [(0, 'marimba', 'G4', -2, 3, 0, 38), (82, 'marimba', 'G4', 0, 3, 0, 48)],
        'tick': TICK,
    },
    'klavier': {
        'richtig': [(0, 'klavier', 'G5', -5, 2), (88, 'klavier', 'C5 E5 C6', 0, 3, 5)],
        'falsch': [(0, 'klavier', 'D#4 D#5', -2, 3, 3, 80), (118, 'klavier', 'C3 C4 C5', 0, 3, 4, 180)],
        'geschafft': [(0, 'klavier', 'C5', -6, 2), (72, 'klavier', 'G5', -5, 2), (148, 'klavier', 'C4 G4 E5 C6 E6', 0, 3, 8)],
        'bonus': [(0, 'klavier', 'E6', -4, 2), (62, 'klavier', 'C6 G6', 0, 3, 4)],
        'start': [(0, 'klavier', 'C4 C5', -2, 2, 5), (135, 'klavier', 'G4 G5', 0, 2, 5)],
        'sieg': [(0, 'klavier', 'F3 A4 C5 F5', -5, 3, 4, 165), (168, 'klavier', 'G3 B4 D5 G5', -4, 3, 4, 185),
                 (352, 'klavier', 'C3 C4 G4 C5 E5 G5 C6', 0, 3, 11)],
        'niederlage': [(0, 'klavier', 'C5 D#5', -3, 2, 5), (205, 'klavier', 'G4 C5', -4, 2, 6), (440, 'klavier', 'C3 G3 D#4 G4 C5', -3, 2, 22)],
        'remis': [(0, 'klavier', 'C4 G4 C5', 0, 2, 5, 175), (205, 'klavier', 'C4 G4 C5', -1, 2, 8)],
        'unerlaubt': [(0, 'klavier', 'C4 C#4', -2, 3, 2, 34), (84, 'klavier', 'C4 C#4', 0, 3, 2, 42)],
        'tick': TICK,
    },
    'harfe': {
        'richtig': [(0, 'harfe', 'G5', -4, 3), (90, 'harfe', 'C5 C6', 0, 3, 6)],
        'falsch': [(0, 'harfe', 'D#4 D#5', -2, 3, 5, 85), (120, 'harfe', 'C4 C5', 0, 3, 6, 190)],
        'geschafft': [(0, 'harfe', 'C5', -5, 3), (76, 'harfe', 'G5', -4, 3), (152, 'harfe', 'C4 G4 C5 E5 C6 E6', 0, 3, 13)],
        'bonus': [(0, 'harfe', 'C6 D6 E6 G6', 0, 3, 34)],
        'start': [(0, 'harfe', 'C4 G4 C5 G5', 0, 3, 46)],
        'sieg': [(0, 'harfe', 'C4 D4 E4 G4 A4 C5 D5 E5 G5 A5', -5, 3, 34), (372, 'harfe', 'C3 G3 C4 E5 G5 C6 E6', 0, 3, 12)],
        'niederlage': [(0, 'harfe', 'C5', -2, 3), (170, 'harfe', 'G4', -3, 3), (356, 'harfe', 'D#4 D#5', -4, 3, 5),
                       (572, 'harfe', 'C3 G3 C4 D#4 G4 C5', -2, 3, 26)],
        'remis': [(0, 'harfe', 'C4 G4 C5', 0, 3, 9), (210, 'harfe', 'C4 G4 C5', -1, 3, 14)],
        'unerlaubt': [(0, 'harfe', 'G4', -2, 3, 0, 36), (84, 'harfe', 'G4', 0, 3, 0, 46)],
        'tick': TICK,
    },
}


def midi(ton: str) -> int:
    return NAMEN.index(ton[:-1]) + 12 * (int(ton[-1]) + 1)


def lautheit(x: np.ndarray, handy: bool = False) -> float:
    """Wie laut etwas wirkt: die lautesten 100 ms, Tiefen schwächer und Höhen stärker gewichtet, wie im Ohr."""
    x = x if x.ndim > 1 else x[:, None]
    f = np.maximum(np.fft.rfftfreq(len(x) + RATE, 1 / RATE), 1)
    # Ein Handy-Lautsprecher gibt unter 350 Hz immer weniger wieder.
    gang = np.sqrt((1 + 2.51 * (f / 1500) ** 4) / (1 + (f / 1500) ** 4)) / (1 + ((350 if handy else 42) / f) ** 4)
    y = np.fft.irfft(np.fft.rfft(x, len(x) + RATE, axis=0) * gang[:, None], axis=0)[:len(x)]
    summe = np.concatenate([[0], np.cumsum((y ** 2).sum(axis=1))])
    n = RATE // 10
    return 10 * np.log10(max((summe[n:] - summe[:-n]).max() / n, 1e-12))


def lade(pfad: str, grundton: float) -> np.ndarray:
    """
    Eine Aufnahme ab ihrem Einsatz, ohne das Rumpeln unter dem Grundton: vorn das lautere Mikrofon, daneben das andere. Es gibt später die Breite, die sich
    in Mono genau aufhebt. So löscht sich auf einem Handy mit nur einem Lautsprecher nichts aus.
    """
    filter_ = ','.join([f'highpass=f={0.6 * grundton:.0f}'] * 2)
    roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', pfad, '-ac', '2', '-ar', str(RATE), '-af', filter_, '-f', 'f32le', '-'], check=True, capture_output=True).stdout
    x = np.frombuffer(roh, '<f4').reshape(-1, 2).astype(float)
    if (x[:RATE, 1] ** 2).sum() > (x[:RATE, 0] ** 2).sum():
        x = x[:, ::-1]
    beginn = max(int(np.nonzero(np.abs(x[:, 0]) > 0.04 * np.abs(x[:, 0]).max())[0][0]) - 40, 0)
    x = x[beginn:beginn + 3 * RATE].copy()
    x[:20] *= np.linspace(0, 1, 20)[:, None]
    x[-4000:] *= np.linspace(1, 0, 4000)[:, None]
    return x


class Instrumente:
    def __init__(self, ordner: str) -> None:
        self.ordner = ordner
        self.toene: dict = {}
        self.fertig: dict = {}
        for name, (ort, muster, versatz) in ORTE.items():
            for datei in sorted(os.listdir(f'{ordner}/{ort}')):
                if datei.endswith('.wav') and (m := re.search(muster, datei)):
                    self.toene.setdefault(name, {})[midi(m['ton']) + versatz, KRAFT[m['kraft']]] = f'{ordner}/{ort}/{datei}'

    def spiele(self, name: str, ton: str, kraft: int) -> np.ndarray:
        """Die nächstgelegene Aufnahme, genau auf den gewünschten Ton gestimmt und auf gleiche Lautheit gebracht."""
        if (name, ton, kraft) not in self.fertig:
            x = lade(f'{self.ordner}/{HOLZ}', 500) if name == 'holz' else self.stimme(name, ton, kraft)
            self.fertig[name, ton, kraft] = x / 10 ** (lautheit(x[:, 0]) / 20)
        return self.fertig[name, ton, kraft]

    def stimme(self, name: str, ton: str, kraft: int) -> np.ndarray:
        soll = midi(ton)
        hoehe, da = min(self.toene[name], key=lambda t: (abs(t[0] - soll), abs(t[1] - kraft)))
        erwartet = 440 * 2 ** ((hoehe - 69) / 12)
        x = lade(self.toene[name][hoehe, da], erwartet)
        # Die wirkliche Tonhöhe messen: der stärkste Ton nahe der erwarteten Stelle.
        spektrum = np.abs(np.fft.rfft(x[1300:23000, 0] * np.hanning(21700), 1 << 19))
        f = np.fft.rfftfreq(1 << 19, 1 / RATE)
        nah = np.abs(1200 * np.log2(np.maximum(f, 1) / erwartet)) < 60
        ist = f[np.argmax(np.where(nah, spektrum, 0))]
        if abs(1200 * np.log2(ist / erwartet)) > 40 or abs(soll - hoehe) > 5:
            raise SystemExit(f'{name} {ton}: Aufnahme passt nicht ({ist:.1f} statt {erwartet:.1f} Hz, {soll - hoehe} Halbtöne)')
        schritt = 440 * 2 ** ((soll - 69) / 12) / ist
        # Vierfach fein abgetastet, damit beim Stimmen keine Fehler entstehen.
        fein = np.fft.irfft(np.fft.rfft(x, axis=0), 4 * len(x), axis=0) * 4
        wo = np.arange(0, len(x) - 1, schritt) * 4
        return np.stack([np.interp(wo, np.arange(len(fein)), fein[:, i]) for i in range(2)], 1)


def raum() -> np.ndarray:
    """Ein kleiner, warmer Raum: wenige frühe Rückwürfe, dann ein dichter Ausklang, links und rechts verschieden."""
    zufall = np.random.default_rng(7)
    n = int(0.8 * RATE)
    t = np.arange(n) / RATE
    f = np.maximum(np.fft.rfftfreq(n, 1 / RATE), 1)
    antwort = np.zeros((n, 2))
    for seite in range(2):
        for von, bis, hall in ((250, 900, 0.55), (900, 3000, 0.45), (3000, 9000, 0.26)):
            band = np.fft.irfft(np.fft.rfft(zufall.normal(size=n)) / (1 + (von / f) ** 6) / (1 + (f / bis) ** 6), n)
            antwort[:, seite] += band / np.sqrt((band ** 2).mean()) * 10 ** (-3 * t / hall) * (t > 0.014)
        for ms in (9, 13, 19, 27, 38):
            antwort[int((ms + zufall.uniform(-1.5, 1.5)) * RATE / 1000), seite] += 9 * 0.8 ** (ms / 9) * zufall.choice([-1, 1])
    return antwort / np.sqrt((antwort ** 2).sum(axis=0))


def signal(anschlaege: list, laenge: float, laut: float, instrumente: Instrumente, hall: np.ndarray) -> np.ndarray:
    n = int(laenge * RATE)
    trocken = np.zeros((n + RATE, 2))
    for wann, name, toene, db, kraft, *rest in anschlaege:
        abstand, aus = (*rest, *(5, None)[len(rest):])
        for i, ton in enumerate(toene.split() or ['']):
            x = instrumente.spiele(name, ton, kraft)
            beginn = int((wann + i * abstand) * RATE / 1000)
            x = x[:len(trocken) - beginn].copy()
            if aus is not None:
                t = np.arange(len(x)) / RATE * 1000 - (aus - i * abstand)
                x *= np.where(t < 0, 1, 0.5 ** (np.maximum(t, 0) / 16))[:, None]
            trocken[beginn:beginn + len(x)] += x * 10 ** (db / 20)
    # Etwas mehr Höhen, damit die Anschläge auch auf kleinen Lautsprechern klar sind.
    f = np.maximum(np.fft.rfftfreq(len(trocken), 1 / RATE), 1)
    trocken = np.fft.irfft(np.fft.rfft(trocken, axis=0) * np.sqrt((1 + 2.51 * (f / 3000) ** 2) / (1 + (f / 3000) ** 2))[:, None], len(trocken), axis=0)
    mitte, breite = trocken.T
    g = len(trocken) + len(hall)
    nass = np.fft.irfft(np.fft.rfft(mitte, g)[:, None] * np.fft.rfft(hall, g, axis=0), g, axis=0)[:n]
    y = np.stack([mitte + 0.3 * breite, mitte - 0.3 * breite], 1)[:n] + 0.14 * nass
    ende = int(min(0.45, laenge * 0.4) * RATE)
    y[-ende:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, ende)))[:, None]
    y *= 10 ** ((laut - (lautheit(y) + lautheit(y, handy=True)) / 2) / 20)
    return y * min(1, 0.8 / np.abs(y).max())


def baue(quelle: str, ziel: str, klang: str) -> str:
    instrumente = Instrumente(quelle)
    hall = raum()
    anfang = np.zeros((int(ANFANG * RATE), 2))
    knack = int(MARKE * RATE)
    anfang[knack - 20:knack + 21] = 0.6 * np.hanning(41)[:, None] ** 2
    teile = [anfang]
    for name, (laenge, laut) in SIGNALE.items():
        teile += [signal(KLAENGE[klang][name], laenge, laut, instrumente, hall), np.zeros((int(STILLE * RATE), 2))]
    alles = np.concatenate(teile).astype('<f4')
    datei = f'{ziel}/signale-{klang}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '3',
                    '-map_metadata', '-1', datei], input=alles.tobytes(), check=True)
    return f'{datei}: {os.path.getsize(datei) // 1024} KB, {len(alles) / RATE:.2f} s'


def faecher() -> dict:
    ab = ANFANG
    erg = {}
    for name, (laenge, _) in SIGNALE.items():
        erg[name] = (round(ab, 2), laenge)
        ab += laenge + STILLE
    return erg


if __name__ == '__main__':
    with ProcessPoolExecutor(3) as gleichzeitig:
        for zeile in gleichzeitig.map(baue, *zip(*[(sys.argv[1], sys.argv[2], k) for k in KLAENGE])):
            print(zeile)
    for name, (ab, laenge) in faecher().items():
        print(f'  {name}: [{ab}, {laenge}],')
