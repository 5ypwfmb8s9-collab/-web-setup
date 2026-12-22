import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { istBrillant, materialFuer } from './brillant'

describe('Brillant-Erkennung', () => {
  it('zählt Material in Bauern-Werten', () => {
    expect(materialFuer(new Chess().fen(), 'w')).toBe(39)
    expect(materialFuer(new Chess().fen(), 'b')).toBe(39)
  })

  it('erkennt einen normalen Zug nicht als Brillant', () => {
    const start = new Chess()
    expect(istBrillant(start, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])).toBe(false)
  })

  it('braucht eine Hauptvariante mit mindestens vier Halbzügen', () => {
    expect(istBrillant(new Chess(), ['e2e4', 'e7e5'])).toBe(false)
  })
})
