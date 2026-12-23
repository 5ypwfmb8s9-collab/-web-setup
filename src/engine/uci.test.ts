import { describe, expect, it } from 'vitest'
import { Variantensammler, bewertungInCp, leseBestmove, leseInfo } from './uci'

describe('UCI-Ausgabe lesen', () => {
  it('liest eine Centipawn-Bewertung mit Hauptvariante', () => {
    const z = leseInfo('info depth 10 seldepth 12 score cp 35 nodes 1200 pv e2e4 e7e5 g1f3')
    expect(z).toEqual({ tiefe: 10, cp: 35, pv: ['e2e4', 'e7e5', 'g1f3'] })
  })

  it('liest ein Matt', () => {
    const z = leseInfo('info depth 8 score mate -3 pv d8h4 g2g3')
    expect(z).toEqual({ tiefe: 8, matt: -3, pv: ['d8h4', 'g2g3'] })
  })

  it('liest auch weitere Varianten bei MultiPV', () => {
    const z = leseInfo('info depth 10 multipv 2 score cp -40 pv d7d5 g1f3')
    expect(z).toEqual({ tiefe: 10, cp: -40, pv: ['d7d5', 'g1f3'] })
  })

  it('ignoriert andere Zeilen', () => {
    expect(leseInfo('readyok')).toBeNull()
    expect(leseInfo('info string NNUE evaluation')).toBeNull()
  })

  it('liest den besten Zug', () => {
    expect(leseBestmove('bestmove e2e4 ponder e7e5')).toBe('e2e4')
    expect(leseBestmove('bestmove (none)')).toBeNull()
    expect(leseBestmove('info depth 3')).toBeNull()
  })

  it('macht Matt vergleichbar mit normalen Bewertungen', () => {
    const matt = bewertungInCp({ tiefe: 9, matt: 2, pv: [] })
    const plus = bewertungInCp({ tiefe: 9, cp: 900, pv: [] })
    expect(matt).toBeGreaterThan(plus)
    expect(bewertungInCp({ tiefe: 9, matt: -2, pv: [] })).toBeLessThan(-plus)
  })
})

describe('Varianten sammeln', () => {
  const sammle = (anzahl: number, ...zeilen: string[]) => {
    const s = new Variantensammler(anzahl)
    const voll = zeilen.map((z) => s.lies(z))
    return { voll, varianten: s.varianten() }
  }
  const tiefe14 = [
    'info depth 14 seldepth 27 multipv 1 score cp -190 nodes 1 pv b1c3 f6h5',
    'info depth 14 seldepth 30 multipv 2 score cp -198 nodes 1 pv e1g1 g7g6',
    'info depth 14 seldepth 30 multipv 3 score cp -204 nodes 1 pv c1b2 f6h5',
  ]

  it('nennt keinen Zug doppelt, wenn die Zeit mitten in einer Tiefe endet', () => {
    // Genau so kam es aus der Engine: Die zweite Zeile ist nur eine Schranke, die dritte noch von vorher.
    const { voll, varianten } = sammle(3, ...tiefe14,
      'info depth 15 seldepth 24 multipv 1 score cp -201 nodes 1 pv e1g1 g7g6',
      'info depth 15 seldepth 14 multipv 2 score cp -207 upperbound nodes 1 pv b1c3 f6h5',
      'info depth 14 seldepth 30 multipv 3 score cp -204 nodes 1 pv c1b2 f6h5',
    )
    expect(voll).toEqual([false, false, true, false, false, false])
    expect(varianten.map((v) => [v.pv[0], v.cp, v.tiefe])).toEqual([['b1c3', -190, 14], ['e1g1', -198, 14], ['c1b2', -204, 14]])
  })

  it('kommt mit weniger Zügen als gewünschten Varianten zurecht', () => {
    const { voll, varianten } = sammle(3,
      'info depth 1 multipv 1 score cp 5 pv g8h8', 'info depth 1 multipv 2 score cp 1 pv g8f8',
      'info depth 2 multipv 1 score cp 6 pv g8f8', 'info depth 2 multipv 2 score cp 3 pv g8h8',
    )
    expect(voll).toEqual([false, false, true, true])
    expect(varianten.map((v) => v.pv[0])).toEqual(['g8f8', 'g8h8'])
    expect(sammle(3, 'info depth 9 multipv 1 score cp 5 pv g8h8').varianten).toHaveLength(1)
  })

  it('übernimmt ein gefundenes Matt sofort', () => {
    const { varianten } = sammle(3, ...tiefe14,
      'info depth 15 multipv 1 score mate 4 nodes 1 pv e1g1 g7g6',
      'info depth 14 multipv 2 score cp -190 nodes 1 pv b1c3 f6h5',
      'info depth 14 multipv 3 score cp -204 nodes 1 pv c1b2 f6h5',
    )
    expect(varianten.map((v) => v.pv[0])).toEqual(['e1g1', 'b1c3', 'c1b2'])
    expect(varianten[0].matt).toBe(4)
  })

  it('hat auch dann ein Ergebnis, wenn noch keine Tiefe vollständig ist', () => {
    expect(sammle(3, 'info depth 1 multipv 1 score cp 5 pv e2e4', 'info depth 1 multipv 2 score cp 9 upperbound pv d2d4').varianten.map((v) => v.pv[0])).toEqual(['e2e4'])
    expect(sammle(3).varianten).toEqual([])
  })
})
