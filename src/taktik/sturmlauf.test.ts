import { describe, expect, it } from 'vitest'
import type { Raetsel } from './aufgaben'
import { bonusZiel } from './sturm'
import { eigenerZug, gegnerzug, punkte, spielerDran, starteSturm, vorbei, type Sturmlauf } from './sturmlauf'

const matt2: Raetsel = { id: 'a', fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 b - - 0 1', zuege: ['g8h8', 'd2d8', 'c8d8', 'd1d8'], wertung: 900, gespielt: 1, themen: ['mateIn2'], tag: false }
const matt1: Raetsel = { ...matt2, id: 'b', fen: '7k/5ppp/8/8/8/8/8/R3K3 b - - 0 1', zuege: ['h8g8', 'a1a8'], themen: ['mateIn1'] }

function zieh(s: Sturmlauf, uci: string) {
  const e = eigenerZug(gegnerzug(s), uci)
  if (!e) throw new Error(`${uci} nicht möglich`)
  return e
}

describe('Aufgaben-Sturm', () => {
  it('zählt gelöste Aufgaben und geht sofort zur nächsten', () => {
    const s = starteSturm([matt2, matt1], 0)
    expect(spielerDran(s)).toBe(false)
    const eins = zieh(s, 'd2d8')
    expect(eins.ausgang).toBe('weiter')
    const zwei = zieh(eins.lauf, 'd1d8')
    expect(zwei).toMatchObject({ ausgang: 'geloest', lauf: { nr: 1, serie: 2, zuege: [] } })
    expect(punkte(zwei.lauf)).toBe(1)
    expect(vorbei(zieh(zwei.lauf, 'a1a8').lauf, 1000)).toBe(true)
  })
  it('ein Fehler kostet zehn Sekunden, die Serie und die Aufgabe', () => {
    const s = { ...starteSturm([matt2, matt1], 0), serie: 4 }
    const f = zieh(s, 'd2d3')
    expect(f).toMatchObject({ ausgang: 'falsch', lauf: { nr: 1, serie: 0, bis: 170_000, zeit: { sekunden: -10 } } })
    expect(punkte(f.lauf)).toBe(0)
  })
  it('Serien bringen Zeit: fünf Züge drei Sekunden', () => {
    const s = { ...starteSturm([matt1, matt2], 0), serie: 4 }
    expect(zieh(s, 'a1a8').lauf).toMatchObject({ serie: 5, bis: 183_000, zeit: { sekunden: 3 } })
    expect(bonusZiel(5)).toEqual({ von: 5, bis: 12, sekunden: 5 })
    expect(bonusZiel(34)).toEqual({ von: 30, bis: 40, sekunden: 10 })
  })
  it('endet mit der Zeit und nimmt keine Züge an, wenn der Gegner dran ist', () => {
    const s = starteSturm([matt1], 0)
    expect(vorbei(s, 179_999)).toBe(false)
    expect(vorbei(s, 180_000)).toBe(true)
    expect(eigenerZug(s, 'a1a8')).toBeNull()
  })
})
