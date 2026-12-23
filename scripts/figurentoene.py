#!/usr/bin/env python3
"""
Schneidet die Töne der Figuren aus gemeinfreien Aufnahmen (CC0, freesound.org, siehe NOTICE.md).
Aufruf: python3 scripts/figurentoene.py <ordner mit <nummer>.mp3> src/ton/figuren.wav     (braucht numpy und ffmpeg)

Am Klang wird nichts verändert, nur geschnitten und gleich laut gestellt.
Die Datei hat gleich lange Fächer, siehe FACH in src/ton/figuren.ts: erst die Aufsetzer, danach das Reiben.
"""
import subprocess
import sys
import wave

import numpy as np

RATE = 44100
FACH = int(0.24 * RATE)
# Ein Stein wird auf ein Brett gesetzt: Aufnahme und Zeitpunkt des Anschlags in Sekunden.
AUFSETZEN = [('840425', 3.32), ('840425', 7.28), ('840425', 16.92), ('840425', 18.43), ('840425', 9.24)]
# Stein reibt auf Stein.
REIBEN = [('576086', 0.70), ('576086', 1.60), ('576086', 2.60)]


def lade(ordner: str, nummer: str) -> np.ndarray:
    roh = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{ordner}/{nummer}.mp3', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(roh, dtype='<f4').astype(float)


def aufsetzer(x: np.ndarray, zeit: float) -> np.ndarray:
    m = int(zeit * RATE)
    stueck = x[m - RATE // 4:m + RATE // 2]
    # Nur zum Finden des Anschlags ohne Trittschall, geschnitten wird das Original.
    f = np.fft.rfftfreq(len(stueck), 1 / RATE)
    klar = np.abs(np.fft.irfft(np.fft.rfft(stueck) * (f > 200), len(stueck)))
    spitze = int(np.argmax(klar))
    vorn = np.nonzero(klar[:spitze + 1] > 0.04 * klar[spitze])[0]
    beginn = int(vorn[vorn > spitze - int(0.02 * RATE)][0]) - 40
    return blende(stueck[beginn:beginn + int(0.23 * RATE)], 40, 2000) * 0.9 / np.abs(stueck).max()


def reiben(x: np.ndarray, zeit: float) -> np.ndarray:
    m = int(zeit * RATE)
    ton = x[m:m + int(0.23 * RATE)]
    return blende(ton, 40, 40) * 0.075 / np.sqrt(np.mean(ton**2))


def blende(ton: np.ndarray, vorn: int, hinten: int) -> np.ndarray:
    """Nur die Schnittkanten, damit es nicht knackt."""
    ton = ton.copy()
    ton[:vorn] *= np.linspace(0, 1, vorn)
    ton[-hinten:] *= np.linspace(1, 0, hinten)
    return ton


def main(quelle: str, ziel: str) -> None:
    aufnahmen = {n: lade(quelle, n) for n in {n for n, _ in AUFSETZEN + REIBEN}}
    toene = [aufsetzer(aufnahmen[n], t) for n, t in AUFSETZEN] + [reiben(aufnahmen[n], t) for n, t in REIBEN]
    alles = np.zeros(FACH * len(toene))
    for i, ton in enumerate(toene):
        alles[i * FACH:i * FACH + len(ton)] = ton
    with wave.open(ziel, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(alles, -1, 1) * 32767).astype('<i2').tobytes())
    print(f'{len(alles) * 2 // 1024} KB, Spitzen', [f'{np.abs(alles[i * FACH:(i + 1) * FACH]).max():.2f}' for i in range(len(toene))])


if __name__ == '__main__':
    main(*sys.argv[1:3])
