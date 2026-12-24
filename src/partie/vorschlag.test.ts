import { describe, expect, it } from 'vitest'
import type { Ergebnis } from '../engine/EngineClient'
import type { Analysezeile } from '../engine/uci'
import { Vorschlagswahl, istGleichGut } from './vorschlag'

type Wert = number | { matt: number }
/** Zwischenstand einer Suche: Zug und Bewertung, beste zuerst. */
function stand(tiefe: number, ...zuege: [uci: string, wert: Wert][]): Ergebnis {
  const varianten: Analysezeile[] = zuege.map(([uci, wert]) => ({ tiefe, pv: [uci], ...(typeof wert === 'number' ? { cp: wert } : wert) }))
  return { bestzug: varianten[0].pv[0], tiefe, varianten }
}
const neu = () => new Vorschlagswahl({ zeigeTiefe: 15, zeigeMs: 1000, tiefe: 17, ms: 2500 })
/** Gibt der Reihe nach alle Stände hinein und sagt, bei welcher Tiefe der Vorschlag erschien und ab welcher die Suche enden darf. */
function verlauf(wahl: Vorschlagswahl, staende: Ergebnis[]) {
  let erschien: number | null = null
  let fertig: number | null = null
  for (const s of staende) {
    if (wahl.nimm(s)) erschien = s.tiefe
    if (wahl.fertig) fertig ??= s.tiefe
  }
  return { erschien, fertig, zug: wahl.gezeigt?.bestzug ?? null }
}
const tiefen = (von: number, bis: number, bau: (t: number) => Ergebnis) => Array.from({ length: bis - von + 1 }, (_, i) => bau(von + i))

describe('Der Vorschlag', () => {
  it('erscheint, sobald der beste Zug über drei Tiefen feststeht, und die Suche endet kurz danach', () => {
    const staende = tiefen(8, 20, (t) => stand(t, ['e2e4', 40], ['d2d4', 10], ['a2a3', -40]))
    expect(verlauf(neu(), staende)).toEqual({ erschien: 15, fertig: 17, zug: 'e2e4' })
  })

  it('wartet, solange Stockfish zwischen verschieden guten Zügen schwankt', () => {
    const wechselhaft = (t: number) => (t % 2 === 0 ? stand(t, ['e2e4', 80], ['d2d4', 10]) : stand(t, ['d2d4', 90], ['e2e4', 0]))
    expect(verlauf(neu(), tiefen(8, 20, wechselhaft))).toEqual({ erschien: null, fertig: null, zug: null })
  })

  it('wartet nicht, wenn Stockfish nur zwischen gleich guten Zügen wechselt', () => {
    const wechselhaft = (t: number) => (t % 2 === 0 ? stand(t, ['e2e4', 40], ['d2d4', 38]) : stand(t, ['d2d4', 41], ['e2e4', 39]))
    expect(verlauf(neu(), tiefen(8, 20, wechselhaft))).toEqual({ erschien: 15, fertig: 17, zug: 'd2d4' })
  })

  it('erscheint nach der Wartezeit auch ohne diese Sicherheit, aber nie aus einer zu flachen Suche', () => {
    const wahl = neu()
    wahl.nimm(stand(11, ['e2e4', 40], ['d2d4', 0]))
    expect(wahl.draenge()).toBe(false)
    expect(wahl.gezeigt).toBeNull()
    expect(wahl.nimm(stand(12, ['d2d4', 40], ['e2e4', 0]))).toBe(true)

    const zweite = neu()
    zweite.nimm(stand(13, ['e2e4', 40], ['d2d4', 0]))
    expect(zweite.gezeigt).toBeNull()
    expect(zweite.draenge()).toBe(true)
    expect(zweite.gezeigt?.bestzug).toBe('e2e4')
    expect(zweite.draenge()).toBe(false)
  })

  it('bleibt während der Suche stehen, auch wenn sich darunter alles ändert', () => {
    const wahl = neu()
    verlauf(wahl, tiefen(12, 15, (t) => stand(t, ['e2e4', 40], ['d2d4', 30])))
    const gezeigt = wahl.gezeigt
    expect(wahl.nimm(stand(16, ['d2d4', 200], ['e2e4', 20]))).toBe(false)
    expect(wahl.draenge()).toBe(false)
    expect(wahl.gezeigt).toBe(gezeigt)
  })

  it('gilt am Ende weiter, wenn ein anderer Zug nur gleich gut ist', () => {
    const wahl = neu()
    verlauf(wahl, tiefen(12, 15, (t) => stand(t, ['e2e4', 40], ['d2d4', 30])))
    const gezeigt = wahl.gezeigt
    // Beurteilt wird ab jetzt mit den neuesten Zahlen, der gezeigte Zug bleibt dabei der beste.
    expect(wahl.schliesse(stand(17, ['d2d4', 45], ['e2e4', 30]))).toEqual(stand(17, ['e2e4', 30], ['d2d4', 45]))
    expect(wahl.gezeigt).toBe(gezeigt)
  })

  it('behält den besten Zug, wird aber berichtigt, wenn eine andere gezeigte Idee doch nichts taugt', () => {
    const verloren = stand(17, ['e2e4', 40], ['d2d4', -200], ['a2a3', -210])
    // Hier gehört d4 nicht mehr zu den dreien. Schon der letzte davon ist zu schwach, also ist es d4 erst recht.
    const verschwunden = stand(17, ['e2e4', 40], ['g1f3', 30], ['a2a3', -210])
    for (const ende of [verloren, verschwunden]) {
      const wahl = neu()
      verlauf(wahl, tiefen(12, 15, (t) => stand(t, ['e2e4', 40], ['d2d4', 30], ['a2a3', -150])))
      expect(wahl.schliesse(ende)).toBe(ende)
      expect(wahl.gezeigt).toBe(ende)
    }
  })

  it('wird nicht angerührt, wenn eine andere Idee nur ein wenig nachlässt', () => {
    const wahl = neu()
    // Aus 7,3 Punkten Abstand werden 8,2. Als neue Idee käme d4 damit nicht mehr infrage.
    verlauf(wahl, tiefen(12, 15, (t) => stand(t, ['e2e4', 40], ['d2d4', -40])))
    const gezeigt = wahl.gezeigt
    wahl.schliesse(stand(17, ['e2e4', 40], ['d2d4', -50]))
    expect(wahl.gezeigt).toBe(gezeigt)
  })

  it('nennt ein Matt, das erst am Ende gefunden wird, auch wenn der Zug derselbe bleibt', () => {
    const wahl = neu()
    verlauf(wahl, tiefen(12, 15, (t) => stand(t, ['h5f7', 900], ['e2e4', 880])))
    const ende = stand(17, ['h5f7', { matt: 5 }], ['e2e4', 900])
    wahl.schliesse(ende)
    expect(wahl.gezeigt).toBe(ende)
  })

  it('gibt für das Urteil über den nächsten Zug immer die neuesten Zahlen weiter', () => {
    const wahl = neu()
    wahl.nimm(stand(8, ['a2a3', 0], ['e2e4', 0]))
    expect(wahl.stand?.tiefe).toBe(8)
    verlauf(wahl, tiefen(12, 15, (t) => stand(t, ['e2e4', 40], ['d2d4', 30])))
    wahl.nimm(stand(16, ['e2e4', 40], ['d2d4', -200]))
    expect(wahl.stand).toEqual(stand(16, ['e2e4', 40], ['d2d4', -200]))
    wahl.nimm(stand(17, ['d2d4', 45], ['e2e4', 38]))
    expect(wahl.stand).toEqual(stand(17, ['e2e4', 38], ['d2d4', 45]))
    // Was gerade als bester Zug zu sehen ist, darf nach dem Ziehen nicht anders heißen.
    wahl.nimm(stand(18, ['d2d4', 200], ['e2e4', 38]))
    expect(wahl.stand).toBe(wahl.gezeigt)
  })

  it('bleibt auch nach einer Unterbrechung stehen, bis die neue Suche mehr weiß', () => {
    const vorher = stand(15, ['e2e4', 40], ['d2d4', 30])
    const wieder = () => new Vorschlagswahl({ zeigeTiefe: 15, zeigeMs: 1000, tiefe: 17, ms: 2500 }, { gezeigt: vorher })
    const wahl = wieder()
    wahl.nimm(stand(8, ['e2e4', 10], ['d2d4', 0]))
    expect(wahl.stand).toBe(vorher)
    expect(verlauf(wahl, tiefen(8, 17, (t) => stand(t, ['d2d4', 90], ['e2e4', 40])))).toEqual({ erschien: null, fertig: 17, zug: 'e2e4' })
    expect(wahl.schliesse(stand(17, ['d2d4', 90], ['e2e4', 40])).bestzug).toBe('d2d4')
    expect(wahl.gezeigt?.bestzug).toBe('d2d4')
    // Eine kürzere Suche weiß es nicht besser.
    const kurz = wieder()
    expect(kurz.schliesse(stand(10, ['d2d4', 90], ['e2e4', 40]))).toBe(vorher)
    expect(kurz.gezeigt).toBe(vorher)
  })

  it('wird am Ende ersetzt, wenn ein anderer Zug klar besser ist oder der gezeigte nicht mehr zu den besten gehört', () => {
    const besser = stand(17, ['d2d4', 120], ['e2e4', 40])
    const ohne = stand(17, ['d2d4', 45], ['c2c4', 44], ['g1f3', 43])
    for (const ende of [besser, ohne]) {
      const wahl = neu()
      verlauf(wahl, tiefen(12, 15, (t) => stand(t, ['e2e4', 40], ['d2d4', 30])))
      expect(wahl.schliesse(ende)).toBe(ende)
      expect(wahl.gezeigt).toBe(ende)
    }
  })

  it('setzt den angekündigten Zug fort, wenn er so gut ist wie der beste', () => {
    const grenzen = { zeigeTiefe: 15, zeigeMs: 1000, tiefe: 17, ms: 2500 }
    const staende = tiefen(12, 17, (t) => stand(t, ['b1c3', 40], ['d2d4', 32], ['g1f3', 30]))
    const wahl = new Vorschlagswahl(grenzen, { angekuendigt: 'g1f3' })
    expect(verlauf(wahl, staende)).toEqual({ erschien: 15, fertig: 17, zug: 'g1f3' })
    expect(wahl.gezeigt?.varianten.map((v) => v.pv[0])).toEqual(['g1f3', 'b1c3', 'd2d4'])
    expect(wahl.schliesse(staende.at(-1)!).bestzug).toBe('g1f3')
    // Endet die Suche vorher, gilt dasselbe.
    expect(new Vorschlagswahl(grenzen, { angekuendigt: 'g1f3' }).schliesse(stand(9, ['b1c3', 40], ['g1f3', 30])).bestzug).toBe('g1f3')
    // Ein besserer Zug geht vor.
    expect(verlauf(new Vorschlagswahl(grenzen, { angekuendigt: 'g1f3' }), tiefen(12, 17, (t) => stand(t, ['b1c3', 90], ['g1f3', 30]))).zug).toBe('b1c3')
    expect(verlauf(new Vorschlagswahl(grenzen, { angekuendigt: 'a2a4' }), staende).zug).toBe('b1c3')
  })

  it('ist das Ergebnis der Suche, wenn sie vorher endet', () => {
    const ende = stand(9, ['e2e4', 40], ['d2d4', 30])
    expect(neu().schliesse(ende)).toBe(ende)
  })

  it('steht früher fest, wenn ein Zug klar der beste ist oder es nur einen erlaubten gibt', () => {
    expect(verlauf(neu(), tiefen(8, 20, (t) => stand(t, ['e4d5', 300], ['a2a3', -50])))).toMatchObject({ erschien: 13, fertig: 13 })
    expect(verlauf(neu(), tiefen(8, 20, (t) => stand(t, ['g1h1', -300])))).toMatchObject({ erschien: 13, fertig: 13 })
  })

  it('bevorzugt das schnellere Matt', () => {
    const matt = (t: number) => stand(t, ['h5f7', { matt: 3 }], ['e2e4', 900])
    expect(verlauf(neu(), tiefen(8, 20, matt))).toEqual({ erschien: 13, fertig: 13, zug: 'h5f7' })
    expect(istGleichGut(stand(15, ['h5f7', { matt: 2 }], ['d1h5', { matt: 4 }]), 'd1h5')).toBe(false)
    expect(istGleichGut(stand(15, ['h5f7', { matt: 2 }], ['d1h5', { matt: 2 }]), 'd1h5')).toBe(true)
    // Ein sicheres Matt ist mehr wert als jeder noch so große Vorteil.
    expect(istGleichGut(stand(15, ['h5f7', { matt: 6 }], ['d1h5', 2000]), 'd1h5')).toBe(false)
  })

  it('bevorzugt auf verlorenem Posten den Zug, der das Matt am längsten hinauszögert', () => {
    expect(istGleichGut(stand(15, ['g8h8', { matt: -8 }], ['g8f8', { matt: -1 }]), 'g8f8')).toBe(false)
    expect(istGleichGut(stand(15, ['g8h8', { matt: -8 }], ['g8f8', { matt: -8 }]), 'g8f8')).toBe(true)
    // Beides ist hoffnungslos, aber nur ein Zug läuft ins Matt.
    expect(istGleichGut(stand(15, ['g8h8', -1500], ['g8f8', { matt: -3 }]), 'g8f8')).toBe(false)
  })
})
