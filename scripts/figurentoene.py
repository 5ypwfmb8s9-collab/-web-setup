#!/usr/bin/env python3
"""
Schneidet die Töne der Figuren aus einer gemeinfreien Aufnahme (CC0, freesound.org, siehe NOTICE.md).
Aufruf: python3 scripts/figurentoene.py <ordner mit <nummer>.mp3> src/ton/figuren.wav     (braucht numpy und ffmpeg)

Jeder Ton ist eine echte Spielfigur, die auf ein Brett gesetzt wird. Weg fallen das Brummen der Aufnahme und
der Nachhall des Zimmers, damit der Schlag kurz und trocken klingt. Die Tiefen sind abgesenkt und die Höhen
angehoben: Handy-Lautsprecher geben unter 450 Hz kaum etwas wieder, und ohne Höhen klingt der Rest dumpf.
Die Datei hat gleich lange Fächer in der Reihenfolge von FAECHER in src/ton/figuren.ts.
"""
import subprocess
import sys
import wave

import numpy as np

RATE = 44100
FACH = int(0.16 * RATE)
# Name: Aufnahme, Zeitpunkt in Sekunden, Anhebung der Tiefen und der Höhen in dB, Halbierung des Nachhalls alle … ms
TOENE = {
    'zug': ('556387', 0.994, -6, 4, 16),
    'schlag': ('556387', 4.633, -3, 2, 20),
    'hell': ('556387', 1.427, -6, 4, 14),
    'leise': ('556387', 6.108, -6, 4, 14),
}


def lade(ordner: str, nummer: str) -> np.ndarray:
    roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{ordner}/{nummer}.mp3', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(roh, dtype='<f4').astype(float)


def schneide(x: np.ndarray, zeit: float, tiefen: float, hoehen: float, halb: float) -> np.ndarray:
    m = int(zeit * RATE)
    stueck = x[m - RATE // 4:m + RATE // 2]
    f = np.fft.rfftfreq(len(stueck), 1 / RATE)
    f = np.maximum(f, 1)
    # Unter 120 Hz ist nur Trittschall. Tiefen heißt hier unter 600 Hz, Höhen über 2 kHz.
    regler = tiefen / (1 + (f / 600) ** 6) + hoehen / (1 + (2000 / f) ** 4)
    gang = 10 ** (regler / 20) / (1 + (120 / f) ** 6)
    klar = np.fft.irfft(np.fft.rfft(stueck) * gang, len(stueck))
    nah = np.abs(klar[RATE // 4 - 900:RATE // 4 + 1800])
    spitze = RATE // 4 - 900 + int(np.argmax(nah))
    vorn = np.nonzero(np.abs(klar[spitze - 500:spitze + 1]) > 0.08 * np.abs(klar[spitze]))[0]
    beginn = spitze - 500 + int(vorn[0]) - 30
    ton = klar[beginn:beginn + FACH - 400].copy()
    t = np.arange(len(ton)) / RATE * 1000
    ab = (spitze - beginn) / RATE * 1000 + 10
    ton *= np.where(t < ab, 1, 0.5 ** ((t - ab) / halb))
    ton[:30] *= np.linspace(0, 1, 30)
    ton[-600:] *= np.linspace(1, 0, 600)
    return ton * 0.9 / np.abs(ton).max()


def main(quelle: str, ziel: str) -> None:
    aufnahmen = {n: lade(quelle, n) for n in {t[0] for t in TOENE.values()}}
    alles = np.zeros(FACH * len(TOENE))
    for i, (nummer, zeit, tiefen, hoehen, halb) in enumerate(TOENE.values()):
        ton = schneide(aufnahmen[nummer], zeit, tiefen, hoehen, halb)
        alles[i * FACH:i * FACH + len(ton)] = ton
    with wave.open(ziel, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(alles, -1, 1) * 32767).astype('<i2').tobytes())
    print(f'{len(alles) * 2 // 1024} KB, Fächer: {", ".join(TOENE)}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
