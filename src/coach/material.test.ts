import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { beute, materialText, materialbilanz, tauschText, tauschgewinn, umgekehrt, vorsprung } from './material'

describe('Tauschgewinn', () => {
  it('rechnet die Schlagfolge zu Ende', () => {
    // Dame schlägt gedeckten Bauern: lohnt nicht.
    expect(tauschgewinn(new Chess('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1'), 'd6')).toBe(0)
    // Turm schlägt ungedeckten Springer.
    expect(tauschgewinn(new Chess('4k3/8/3n4/8/8/8/3R4/4K3 w - - 0 1'), 'd6')).toBe(3)
    // Springer schlägt gedeckten Turm: Gewinn der Qualität.
    expect(tauschgewinn(new Chess('4k3/2p5/3r4/8/4N3/8/8/4K3 w - - 0 1'), 'd6')).toBe(2)
  })
  it('zählt gefesselte Angreifer nicht mit', () => {
    // Der Springer e4 ist durch den Turm e8 gefesselt und darf den Läufer d6 nicht schlagen.
    expect(tauschgewinn(new Chess('4r1k1/8/3b4/8/4N3/8/8/4K3 w - - 0 1'), 'd6')).toBe(0)
  })
  it('findet alles, was zu holen ist', () => {
    const s = new Chess('4k3/8/3n4/8/8/8/3R4/4K3 b - - 0 1')
    expect(beute(s, 'w').map((b) => b.feld)).toEqual(['d6'])
  })
})

describe('Materialbilanz', () => {
  it('zählt einen Abtausch als ausgeglichen', () => {
    const fen = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'
    expect(materialbilanz(fen, ['b5c6', 'd7c6'], 'w').wert).toBe(0)
    // Mitten im Abtausch abgeschnitten zählt der letzte ruhige Stand.
    expect(materialbilanz(fen, ['b5c6'], 'w').wert).toBe(0)
  })
  it('nennt gewonnenes und verlorenes Material beim Namen', () => {
    const b = materialbilanz('4k3/8/3n4/8/8/8/3R4/4K3 w - - 0 1', ['d2d6'], 'w')
    expect(b.wert).toBe(3)
    expect(materialText(b.arten)).toBe('einen Springer')
    expect(materialText(umgekehrt({ p: 0, n: 0, b: 0, r: 0, q: -1 }))).toBe('die Dame')
    expect(materialText({ p: 0, n: -1, b: 0, r: 1, q: 0 })).toContain('Qualität')
    expect(materialText({ p: 2, n: 0, b: 0, r: 0, q: 0 })).toBe('zwei Bauern')
  })
})

describe('Vorsprung an Material', () => {
  it('zeigt nur überzählige Figuren und den Gesamtwert', () => {
    // Weiß hat Turm gegen Läufer und einen Bauern weniger.
    const fen = '4k3/pp4b1/8/8/8/8/P7/R3K3 w - - 0 1'
    expect(vorsprung(fen, 'w')).toEqual({ figuren: ['r'], wert: 1 })
    expect(vorsprung(fen, 'b')).toEqual({ figuren: ['b', 'p'], wert: 0 })
  })
})

describe('Material beim Namen nennen', () => {
  const nichts = { p: 0, n: 0, b: 0, r: 0, q: 0 }
  it('nennt bei Gewinn und Verlust den Gegenwert', () => {
    expect(tauschText({ ...nichts, n: 1, p: -2 })).toBe('einen Springer für zwei Bauern')
    expect(tauschText({ ...nichts, q: 1, r: -1 })).toBe('die Dame für einen Turm')
    expect(tauschText({ ...nichts, n: 1 })).toBe('einen Springer')
  })
  it('Läufer gegen Springer zählt nicht als Gewinn', () => {
    expect(materialText({ ...nichts, n: 1, b: -1, p: 1 })).toBe('einen Bauern')
    expect(tauschText({ ...nichts, n: -1, b: 1, p: 2 })).toBe('zwei Bauern')
  })
})
