import { describe, expect, it } from 'vitest'
import { analyse } from '../coach/testhilfe'
import { analysierePartie } from './partie'

/** Schäfermatt: Schwarz stellt mit 3…Sf6 ein Matt ein. */
const SCHAEFER = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']
const WERTE = [
  analyse([30, 'e2e4']), analyse([-30, 'e7e5']), analyse([30, 'g1f3'], [10, 'f1c4']), analyse([-10, 'g8f6'], [-12, 'b8c6']),
  analyse([10, 'g1f3'], [-20, 'd1h5']), analyse([20, 'g7g6']), analyse(['#1', 'h5f7']),
]

describe('Partie-Analyse', () => {
  it('liefert Kurve, Einstufungen und Genauigkeit', async () => {
    const schritte: number[] = []
    const a = await analysierePartie(SCHAEFER, (i) => Promise.resolve(WERTE[i]), { fortschritt: (n) => schritte.push(n) })
    expect(a?.kurve).toHaveLength(8)
    expect(a?.kurve[0]).toBeCloseTo(52.8, 0)
    expect(a?.kurve.at(-1)).toBe(100)
    expect(a?.zuege[5]).toMatchObject({ san: 'Nf6', bewertung: 'patzer', bestzug: 'g7g6' })
    expect(a?.zuege[6].bewertung).toBe('bester')
    expect(a!.genauigkeit.w).toBeGreaterThan(90)
    expect(a!.genauigkeit.b).toBeLessThan(a!.genauigkeit.w)
    expect(schritte.at(-1)).toBe(8)
  })

  it('zählt nur Fehler der eigenen Seite', async () => {
    const auswerter = (i: number) => Promise.resolve(WERTE[i])
    expect((await analysierePartie(SCHAEFER, auswerter, { farbe: 'b' }))?.fehler).toEqual([5])
    expect((await analysierePartie(SCHAEFER, auswerter, { farbe: 'w' }))?.fehler).toEqual([])
  })

  it('rechnet die Züge der gewählten Eröffnung weder als Fehler noch in die Genauigkeit', async () => {
    const auswerter = (i: number) => Promise.resolve(WERTE[i])
    // 3…Sf6 stand schon fest: Schwarz hat danach keinen eigenen Zug mehr gemacht.
    const danach = await analysierePartie(SCHAEFER, auswerter, { farbe: 'b', vorgabe: 6 })
    expect(danach?.fehler).toEqual([])
    expect(danach?.genauigkeit.b).toBe(100)
    // Eine Vorgabe mit ungerader Zugzahl vertauscht die Farben nicht.
    const ab = await analysierePartie(SCHAEFER, auswerter, { farbe: 'b', vorgabe: 5 })
    expect(ab?.fehler).toEqual([5])
    expect(ab!.genauigkeit.b).toBeLessThan(ab!.genauigkeit.w)
  })

  it('lässt sich abbrechen und meldet eine ausgefallene Engine', async () => {
    let n = 0
    expect(await analysierePartie(SCHAEFER, (i) => Promise.resolve(WERTE[i]), { abbruch: () => ++n > 3 })).toBeNull()
    await expect(analysierePartie(SCHAEFER, () => Promise.resolve(null))).rejects.toThrow('Engine')
  })
})
