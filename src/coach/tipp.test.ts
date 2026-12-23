import { describe, expect, it } from 'vitest'
import { STARTSTELLUNG } from '../game/rules'
import { analyse } from './testhilfe'
import { tipps } from './tipp'

describe('Tipps in drei Stufen', () => {
  it('werden von Stufe zu Stufe genauer', () => {
    const t = tipps(STARTSTELLUNG, analyse([30, 'g1f3']))
    expect(t).toHaveLength(3)
    expect(t[0].text).toBe('Eine Figur wartet noch auf ihrem Startfeld.')
    expect(t[0].feld).toBeUndefined()
    expect(t[1]).toMatchObject({ text: 'Schau auf deinen Springer auf g1. Wo stünde er besser?', feld: 'g1' })
    expect(t[2].pfeil).toEqual({ von: 'g1', nach: 'f3' })
    expect(t[2].text).toContain('Spiel Sf3: Entwickelt den Springer')
  })
  it('die erste Stufe verrät weder Figur noch Feld', () => {
    for (const [fen, zug] of [
      ['6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8'],
      ['4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5'],
      ['r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7'],
    ]) {
      expect(tipps(fen, analyse([300, zug]))[0].text).not.toMatch(/[a-h][1-8]/)
    }
  })
  it('sagt bei der Dame „sie“ und nennt ein Matt in mehreren Zügen', () => {
    const t = tipps('4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1', analyse(['#7', 'd2d6']))
    expect(t[0].text).toBe('Du kannst in 7 Zügen matt setzen.')
    expect(t[1].text).toContain('Wo stünde sie besser')
  })
  it('ohne Zug gibt es keinen Tipp', () => {
    expect(tipps(STARTSTELLUNG, { bestzug: null, varianten: [], tiefe: 0 })).toEqual([])
  })
})
