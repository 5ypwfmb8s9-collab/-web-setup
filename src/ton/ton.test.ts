import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { FACH, FAECHER, KLANGARTEN, naechstesKnistern, type Klangart } from './figuren'
import aufnahmen from './figuren.wav?inline'
import { SIGNALARTEN, STELLEN, versatz } from './signale'
import glas from './signale-glas.mp3?inline'
import harfe from './signale-harfe.mp3?inline'
import klavier from './signale-klavier.mp3?inline'
import marimba from './signale-marimba.mp3?inline'
import { begrenze, klangZuZug } from './ton'

const klang = (fen: string, zug: string) => klangZuZug(new Chess(fen).move(zug))

describe('Klang zum Zug', () => {
  it('unterscheidet Zug, Schlagen, Rochade, Schach, Umwandlung und Matt', () => {
    expect(klang('4k3/8/8/8/8/8/4P3/4K2R w K - 0 1', 'e4')).toBe('zug')
    expect(klang('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5')).toBe('schlagen')
    expect(klang('4k3/8/8/8/8/8/4P3/4K2R w K - 0 1', 'O-O')).toBe('rochade')
    expect(klang('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8+')).toBe('schach')
    expect(klang('8/P7/8/8/8/8/2k5/4K3 w - - 0 1', 'a8=Q')).toBe('umwandlung')
    expect(klang('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8#')).toBe('schlagen')
  })
})

describe('Begrenzer', () => {
  it('lässt normale Töne unverändert und hält auch zwei zugleich unter der Grenze', () => {
    for (const w of [0, 0.01, -0.35, 0.8, -0.8]) expect(begrenze(w)).toBe(w)
    let vorher = -2
    for (let w = -2; w <= 2; w += 0.05) {
      const jetzt = begrenze(w)
      expect(Math.abs(jetzt)).toBeLessThan(0.99)
      expect(jetzt).toBeGreaterThanOrEqual(vorher)
      vorher = jetzt
    }
  })
})

describe('Aufnahmen der Figuren', () => {
  const bytes = Uint8Array.from(atob(aufnahmen.split(',')[1]), (z) => z.charCodeAt(0))
  const werte = new Int16Array(bytes.buffer, 44)
  const fach = FACH * 44100
  const spitze = (von: number, bis: number) => werte.subarray(von, bis).reduce((m, w) => Math.max(m, Math.abs(w)), 0) / 32768

  it('haben genau die Fächer, die der Code abspielt', () => {
    expect(new DataView(bytes.buffer).getUint32(24, true)).toBe(44100)
    expect(werte.length).toBe(FAECHER.length * fach)
  })

  it('setzen ohne Verzögerung auf, klingen vor dem nächsten Fach aus und übersteuern nicht', () => {
    for (let i = 0; i < FAECHER.length; i++) {
      expect(spitze(i * fach, i * fach + 0.012 * 44100)).toBeGreaterThan(0.6)
      expect(spitze((i + 1) * fach - 400, (i + 1) * fach)).toBe(0)
    }
    expect(spitze(0, werte.length)).toBeLessThan(0.98)
  })

  const arten = Object.keys(KLANGARTEN) as Klangart[]
  /** Lautstärke eines Knisterns je Millisekunde. */
  const verlauf = (name: (typeof FAECHER)[number]) => {
    const ab = FAECHER.indexOf(name) * fach
    return Array.from({ length: 100 }, (_, ms) => spitze(ab + ms * 44.1, ab + (ms + 1) * 44.1))
  }
  // Ein Knackser beginnt, wo es innerhalb einer Millisekunde mindestens dreimal so laut wird.
  const knackser = (laut: number[]) => laut.flatMap((l, ms) => (l > 0.05 && l > 3 * (laut[ms - 1] ?? 0) ? [ms] : []))
  const muster = (art: Klangart) => ([1, 2, 3] as const).map((nr) => verlauf(`${art}${nr}`))

  it('knistern nach dem harten Knack weiter, immer leiser und in jedem Muster anders', () => {
    for (const art of arten) {
      for (const laut of muster(art)) {
        // Vorn sitzt bei jedem Klang derselbe Knack.
        expect(Math.max(...laut.slice(0, 5))).toBeCloseTo(0.9, 2)
        expect(Math.max(...laut.slice(0, 5))).toBeGreaterThan(Math.max(...laut.slice(5, 25)))
        expect(Math.max(...laut.slice(5, 25))).toBeGreaterThan(1.5 * Math.max(...laut.slice(28)))
      }
      expect(new Set(muster(art).map((laut) => knackser(laut).join())).size).toBe(3)
    }
    for (const laut of [...muster('fein'), ...muster('stark')]) expect(knackser(laut).length).toBeGreaterThanOrEqual(6)
  })

  it('knistern in den drei Klängen zur Wahl hörbar verschieden stark', () => {
    // Wie laut es nach dem Knack insgesamt noch ist.
    const danach = (art: Klangart) => muster(art).map((laut) => laut.slice(5).reduce((summe, l) => summe + l, 0))
    expect(arten).toEqual(['knackig', 'fein', 'stark'])
    expect(Math.min(...danach('fein'))).toBeGreaterThan(1.5 * Math.max(...danach('knackig')))
    expect(Math.min(...danach('stark'))).toBeGreaterThan(1.5 * Math.max(...danach('fein')))
  })

  it('wechseln das Knistern bei jedem Schlag und bleiben beim gewählten Klang', () => {
    for (const art of arten) {
      let vorher = ''
      for (const zufall of [0, 0, 0.4, 0.6, 0.999, 0.999, 0]) {
        const jetzt = naechstesKnistern(art, zufall)
        expect(FAECHER).toContain(jetzt)
        expect(jetzt.slice(0, -1)).toBe(art)
        expect(jetzt).not.toBe(vorher)
        vorher = jetzt
      }
    }
  })

  it('klingen hell genug für einen Handy-Lautsprecher, Schlagen und Schach heller als ein Zug', () => {
    // Je mehr sich der Klang von Wert zu Wert ändert, desto höher liegt er. Das ergibt eine mittlere Tonhöhe in Hertz.
    const hoehe = (name: (typeof FAECHER)[number]) => {
      const w = werte.subarray(FAECHER.indexOf(name) * fach, FAECHER.indexOf(name) * fach + 0.05 * 44100)
      let schritte = 0
      let summe = 0
      for (let i = 1; i < w.length; i++) {
        schritte += (w[i] - w[i - 1]) ** 2
        summe += w[i] ** 2
      }
      return (Math.sqrt(schritte / summe) * 44100) / (2 * Math.PI)
    }
    expect(hoehe('zug')).toBeGreaterThan(1500)
    expect(hoehe('schlag')).toBeGreaterThan(hoehe('zug'))
    expect(hoehe('hell')).toBeGreaterThan(hoehe('zug'))
  })
})

describe('Aufnahmen der Signale', () => {
  const stellen = Object.values(STELLEN)

  it('liegen hintereinander und überlappen sich nicht', () => {
    stellen.slice(1).forEach(([ab], i) => expect(ab - stellen[i][0] - stellen[i][1]).toBeCloseTo(0.06, 5))
  })

  it('gibt es für jedes Instrument zur Wahl, genau so lang, wie der Code sie abspielt', () => {
    const dateien = { glas, marimba, klavier, harfe }
    expect(Object.keys(SIGNALARTEN)).toEqual(Object.keys(dateien))
    const [ab, dauer] = stellen[stellen.length - 1]
    for (const datei of Object.values(dateien)) {
      const bytes = Uint8Array.from(atob(datei.split(',')[1]), (z) => z.charCodeAt(0))
      // Der erste Block nennt hinter „Xing“ die Zahl der Blöcke. Jeder hat 1152 Werte, bis zu drei füllen nur auf.
      const kopf = new TextDecoder('latin1').decode(bytes.subarray(0, 200)).indexOf('Xing')
      expect(kopf).toBeGreaterThan(0)
      const laenge = (new DataView(bytes.buffer).getUint32(kopf + 8) * 1152) / 44100
      expect(laenge).toBeGreaterThan(ab + dauer + 0.06)
      expect(laenge).toBeLessThan(ab + dauer + 0.06 + (3 * 1152) / 44100)
    }
  })

  it('werden auch dann genau getroffen, wenn das Gerät die ganze Datei verschiebt', () => {
    for (const rate of [44100, 48000]) {
      for (const verschoben of [0, 0.012, 0.0251, 0.05]) {
        const werte = new Float32Array(rate)
        werte[Math.round((0.04 + verschoben) * rate)] = -0.5
        // Dahinter beginnt schon das erste Signal, auch wenn es lauter ist.
        werte[Math.round((STELLEN.richtig[0] + verschoben) * rate) + 1] = 0.9
        expect(versatz(werte, rate)).toBeCloseTo(verschoben, 4)
      }
    }
  })
})
