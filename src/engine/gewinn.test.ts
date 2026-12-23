import { describe, expect, it } from 'vitest'
import { cpAusGewinn, gewinnAusCp, gewinnVon, genauigkeitPartie, genauigkeitZug } from './gewinn'

describe('Gewinnchancen', () => {
  it('ist bei Gleichstand 50 Prozent und symmetrisch', () => {
    expect(gewinnAusCp(0)).toBe(50)
    expect(gewinnAusCp(100) + gewinnAusCp(-100)).toBeCloseTo(100)
    expect(gewinnAusCp(100)).toBeCloseTo(59.1, 1)
  })
  it('sättigt bei klarem Vorteil und behandelt Matt als entschieden', () => {
    expect(gewinnAusCp(900) - gewinnAusCp(700)).toBeLessThan(4)
    expect(gewinnVon({ matt: 3 })).toBe(100)
    expect(gewinnVon({ matt: -1 })).toBe(0)
  })
})

describe('Genauigkeit', () => {
  it('ist 100 ohne Verlust und sinkt mit dem Verlust an Gewinnchance', () => {
    expect(genauigkeitZug(50, 55)).toBe(100)
    expect(genauigkeitZug(50, 45)).toBeCloseTo(80.8, 0)
    expect(genauigkeitZug(50, 20)).toBeLessThan(30)
  })
  it('bewertet eine solide Partie hoch: je Zug 30 Centipawn Verlust ergibt rund 88 statt 25', () => {
    // Beide Seiten geben abwechselnd 30 Centipawn ab.
    const verlauf = Array.from({ length: 41 }, (_, i) => gewinnAusCp(i % 2 === 0 ? 15 : -15))
    const g = genauigkeitPartie(verlauf)
    expect(g.w).toBeGreaterThan(85)
    expect(g.w).toBeLessThan(93)
  })
  it('trennt die Seiten: nur Schwarz macht Fehler', () => {
    const verlauf = [50, 50, 65, 65, 80, 80, 92, 92, 98]
    const g = genauigkeitPartie(verlauf)
    expect(g.w).toBe(100)
    expect(g.b).toBeLessThan(70)
  })
  it('kommt mit leeren und sehr kurzen Partien zurecht', () => {
    expect(genauigkeitPartie([50])).toEqual({ w: 100, b: 100 })
    expect(genauigkeitPartie([50, 40]).w).toBeLessThan(75)
    expect(genauigkeitPartie([50, 40]).b).toBe(100)
  })
})

it('rechnet eine Gewinnchance zurück in Bauernwerte', () => {
  for (const cp of [-600, -120, 0, 35, 400]) expect(cpAusGewinn(gewinnAusCp(cp))).toBeCloseTo(cp, 5)
  // An den Rändern begrenzt, sonst käme unendlich heraus.
  expect(cpAusGewinn(100)).toBeLessThan(1000)
  expect(cpAusGewinn(0)).toBeGreaterThan(-1000)
})
