#!/usr/bin/env python3
"""
Schneidet die Töne der Figuren aus gemeinfreien Aufnahmen (CC0, freesound.org, siehe NOTICE.md).
Aufruf: python3 scripts/figurentoene.py <ordner mit <nummer>.mp3> src/ton/figuren.wav     (braucht numpy und ffmpeg)

Jeder Ton ist eine echte Spielfigur, die auf ein Brett gesetzt wird. Weg fallen das Brummen der Aufnahme und
der Nachhall des Zimmers, damit der Schlag kurz und trocken klingt. Die Tiefen sind abgesenkt und die Höhen
angehoben: Handy-Lautsprecher geben unter 450 Hz kaum etwas wieder, und ohne Höhen klingt der Rest dumpf.

Über jedem Schlag liegt beim Abspielen ein Knistern. Es besteht aus einzelnen echten Knacksern von Go-Steinen und
kleinen Schachfiguren, die beim Aufsetzen nachwackeln. Vorn sitzt immer derselbe harte Doppelknack, danach folgen
feine Knackser, die seltener und leiser werden. Sie haben kaum eigenen Ton, deshalb bleibt die Tonhöhe die des Schlags.
In den Einstellungen stehen drei Klänge zur Wahl, die sich nur in diesen feinen Knacksern unterscheiden.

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
# Einzelne Knackser: Aufnahme und Zeitpunkt in Sekunden.
KNACKSER = {
    'hart': ('840425', 9.2410), 'stein': ('840425', 11.1082),
    'fein': ('849792', 10.7629), 'hell': ('849792', 10.9124), 'rau': ('849792', 10.6263),
}
# Welcher Knackser wann (in ms) und wie laut (in dB) kommt.
VORN = [('hart', 0, 0), ('rau', 2.7, -4)]
# Drei Klänge zur Wahl, jeder mit drei Mustern, damit nicht jeder Zug gleich klingt.
KNISTERN = {
    'knackig1': [('fein', 6.9, -13), ('stein', 11.3, -17), ('hell', 16.2, -15)],
    'knackig2': [('hell', 7.8, -14), ('fein', 10.4, -15), ('rau', 17.6, -17)],
    'knackig3': [('fein', 6.1, -14), ('hell', 12.9, -14), ('rau', 15.7, -18)],
    'fein1': [('fein', 6.9, -4), ('stein', 11.3, -8), ('hell', 16.2, -6), ('fein', 23.1, -9), ('rau', 29.4, -12),
              ('hell', 38.6, -12), ('fein', 49.5, -16)],
    'fein2': [('hell', 7.8, -5), ('fein', 10.4, -6), ('rau', 17.6, -8), ('hell', 21.9, -8), ('stein', 30.8, -12),
              ('fein', 35.2, -11), ('hell', 46.3, -15)],
    'fein3': [('fein', 6.1, -5), ('hell', 12.9, -5), ('rau', 15.7, -9), ('fein', 20.6, -8), ('hell', 31.7, -11),
              ('stein', 34.9, -14), ('fein', 43.4, -14), ('hell', 55.0, -17)],
    'stark1': [('fein', 5.9, -1), ('stein', 9.4, -4), ('hell', 13.1, -2), ('rau', 17.6, -5), ('fein', 21.2, -4), ('hell', 27.3, -5),
               ('stein', 31.0, -9), ('fein', 36.8, -7), ('hell', 44.1, -9), ('rau', 52.9, -12), ('fein', 61.5, -12), ('hell', 74.0, -15)],
    'stark2': [('hell', 6.4, -1), ('fein', 8.9, -3), ('rau', 14.8, -4), ('hell', 18.3, -3), ('stein', 24.4, -8), ('fein', 27.9, -5),
               ('hell', 34.6, -6), ('fein', 40.2, -9), ('rau', 47.7, -11), ('hell', 56.3, -11), ('fein', 69.8, -14)],
    'stark3': [('fein', 5.5, -2), ('hell', 10.8, -1), ('stein', 14.0, -6), ('fein', 17.1, -3), ('hell', 24.9, -5), ('rau', 28.8, -7),
               ('fein', 33.5, -6), ('hell', 42.0, -8), ('stein', 46.6, -12), ('fein', 55.7, -11), ('hell', 66.1, -13), ('fein', 78.2, -16)],
}
VORLAUF = 30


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
    beginn = spitze - 500 + int(vorn[0]) - VORLAUF
    ton = klar[beginn:beginn + FACH - 400].copy()
    t = np.arange(len(ton)) / RATE * 1000
    ab = (spitze - beginn) / RATE * 1000 + 10
    ton *= np.where(t < ab, 1, 0.5 ** ((t - ab) / halb))
    ton[:30] *= np.linspace(0, 1, 30)
    ton[-600:] *= np.linspace(1, 0, 600)
    return ton * 0.9 / np.abs(ton).max()


def knackser(x: np.ndarray, zeit: float) -> np.ndarray:
    """Ein einzelner Knackser ohne Tiefen, genau am Einsatz beschnitten und nach gut 1 ms trocken ausgeblendet."""
    m = int(zeit * RATE)
    stueck = x[m - 2205:m + 3087]
    f = np.maximum(np.fft.rfftfreq(len(stueck) + 8192, 1 / RATE), 1)
    hell = np.fft.irfft(np.fft.rfft(stueck, len(stueck) + 8192) / (1 + (2600 / f) ** 4))[:len(stueck)]
    spitze = 2115 + int(np.argmax(np.abs(hell[2115:2295])))
    vorn = np.nonzero(np.abs(hell[spitze - 70:spitze + 1]) > 0.12 * np.abs(hell[spitze]))[0]
    beginn = spitze - 70 + int(vorn[0]) - 5
    ton = hell[beginn:beginn + int(0.006 * RATE)].copy()
    t = np.arange(len(ton)) / RATE * 1000
    ab = (spitze - beginn) / RATE * 1000 + 0.3
    ton *= np.where(t < ab, 1, 0.5 ** ((t - ab) / 0.9))
    ton[:5] *= np.linspace(0, 1, 5)
    ton[-60:] *= np.linspace(1, 0, 60)
    return ton / np.abs(ton).max()


def knistern(muster: list, vorrat: dict) -> np.ndarray:
    ton = np.zeros(FACH)
    for name, ms, db in VORN + muster:
        beginn = VORLAUF + int(ms * RATE / 1000)
        ton[beginn:beginn + len(vorrat[name])] += vorrat[name] * 10 ** (db / 20)
    return ton * 0.9 / np.abs(ton).max()


def main(quelle: str, ziel: str) -> None:
    aufnahmen = {n: lade(quelle, n) for n in {t[0] for t in [*TOENE.values(), *KNACKSER.values()]}}
    vorrat = {name: knackser(aufnahmen[nummer], zeit) for name, (nummer, zeit) in KNACKSER.items()}
    toene = [schneide(aufnahmen[nummer], *rest) for nummer, *rest in TOENE.values()]
    toene += [knistern(muster, vorrat) for muster in KNISTERN.values()]
    alles = np.zeros(FACH * len(toene))
    for i, ton in enumerate(toene):
        alles[i * FACH:i * FACH + len(ton)] = ton
    with wave.open(ziel, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(alles, -1, 1) * 32767).astype('<i2').tobytes())
    print(f'{len(alles) * 2 // 1024} KB, Fächer: {", ".join([*TOENE, *KNISTERN])}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
