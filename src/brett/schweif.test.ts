import { describe, expect, it } from 'vitest'
import { neigungNach, ortZu } from './schweif'

describe('Weg einer gezogenen Figur', () => {
  const spur = [{ t: 100, x: 0, y: 0 }, { t: 110, x: 20, y: 0 }, { t: 130, x: 20, y: 40 }]
  it('liegt zwischen zwei gemessenen Punkten', () => {
    expect(ortZu(spur, 105)).toEqual({ x: 10, y: 0 })
    expect(ortZu(spur, 120)).toEqual({ x: 20, y: 20 })
  })
  it('bleibt vor dem ersten und nach dem letzten Punkt stehen', () => {
    expect(ortZu(spur, 50)).toEqual({ x: 0, y: 0 })
    expect(ortZu(spur, 500)).toEqual({ x: 20, y: 40 })
  })
})

describe('Neigung einer gezogenen Figur', () => {
  /** Bewegt sich `ms` lang mit gleichem Tempo, gezeichnet alle `bild` Millisekunden. */
  const nach = (ab: number, tempo: number, ms: number, bild = 16) => {
    let n = ab
    for (let t = 0; t < ms; t += bild) n = neigungNach(n, tempo, bild)
    return n
  }
  it('legt sich in die Richtung des Zugs und nie weiter als 13 Grad', () => {
    expect(nach(0, 0.008, 320)).toBeCloseTo(6.5, 0)
    expect(nach(0, 0.008, 320)).toBeCloseTo(-nach(0, -0.008, 320))
    expect(nach(0, 5, 2000)).toBeLessThanOrEqual(13)
    expect(nach(0, -5, 2000)).toBeGreaterThanOrEqual(-13)
  })
  it('folgt weich statt mit einem Ruck und richtet sich in Ruhe wieder auf', () => {
    expect(neigungNach(0, 0.016, 16)).toBeLessThan(3)
    expect(nach(13, 0, 400)).toBeLessThan(0.2)
    expect(nach(0, 0, 400)).toBe(0)
  })
  it('sieht bei 60 und 120 Bildern in der Sekunde gleich aus', () => {
    expect(nach(0, 0.01, 96, 8)).toBeCloseTo(nach(0, 0.01, 96, 16))
  })
})
