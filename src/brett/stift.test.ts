import { describe, expect, it } from 'vitest'
import { pfeilPfad, punktVon } from './geometrie'
import { mausfarbe, mitStrich, type Strich } from './stift'

const ohne = { shiftKey: false, altKey: false, ctrlKey: false }

describe('Zeichnen auf dem Brett', () => {
  it('Farben mit der Maus wie bei chess.com', () => {
    expect([mausfarbe(ohne, false), mausfarbe(ohne, true)]).toEqual(['orange', 'rot'])
    expect([mausfarbe({ ...ohne, ctrlKey: true }, false), mausfarbe({ ...ohne, ctrlKey: true }, true)]).toEqual(['rot', 'orange'])
    expect(mausfarbe({ ...ohne, shiftKey: true }, false)).toBe('gruen')
    expect(mausfarbe({ ...ohne, altKey: true }, true)).toBe('blau')
  })

  it('derselbe Strich noch einmal löscht, eine andere Farbe färbt um', () => {
    const a: Strich = { von: 'e2', nach: 'e4', farbe: 'orange' }
    const b: Strich = { von: 'd4', nach: 'd4', farbe: 'rot' }
    const beide = mitStrich(mitStrich([], a), b)
    expect(beide).toEqual([a, b])
    expect(mitStrich(beide, a)).toEqual([b])
    expect(mitStrich(beide, { ...a, farbe: 'gruen' })).toEqual([b, { ...a, farbe: 'gruen' }])
    // Der Gegenpfeil ist ein anderer Pfeil.
    expect(mitStrich(beide, { von: 'e4', nach: 'e2', farbe: 'orange' })).toHaveLength(3)
  })

  it('Pfeile enden in der Mitte des Zielfelds, beim Springer über Eck', () => {
    const ecken = (von: string, nach: string) => [...pfeilPfad(punktVon(von), punktVon(nach)).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(ecken('e2', 'e4')).toHaveLength(7)
    expect(ecken('e2', 'e4')).toContainEqual([4.5, 4.5])
    for (const [von, nach, spitze] of [['g1', 'f3', [5.5, 5.5]], ['b1', 'd2', [3.5, 6.5]], ['g8', 'h6', [7.5, 2.5]], ['c6', 'a5', [0.5, 3.5]]] as const) {
      const p = ecken(von, nach)
      expect(p).toHaveLength(9)
      expect(p).toContainEqual([...spitze])
      // Alle Ecken bleiben im Rechteck zwischen Start und Ziel, bis auf die halbe Breite der Spitze.
      const a = punktVon(von)
      const b = punktVon(nach)
      for (const [x, y] of p) {
        expect(x).toBeGreaterThan(Math.min(a.s, b.s) + 0.5 - 0.27)
        expect(x).toBeLessThan(Math.max(a.s, b.s) + 0.5 + 0.27)
        expect(y).toBeGreaterThan(Math.min(a.z, b.z) + 0.5 - 0.27)
        expect(y).toBeLessThan(Math.max(a.z, b.z) + 0.5 + 0.27)
      }
    }
  })
})
