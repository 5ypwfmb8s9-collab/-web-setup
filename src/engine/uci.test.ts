import { describe, expect, it } from 'vitest'
import { bewertungInCp, leseBestmove, leseInfo } from './uci'

describe('UCI-Ausgabe lesen', () => {
  it('liest eine Centipawn-Bewertung mit Hauptvariante', () => {
    const z = leseInfo('info depth 10 seldepth 12 score cp 35 nodes 1200 pv e2e4 e7e5 g1f3')
    expect(z).toEqual({ tiefe: 10, cp: 35, pv: ['e2e4', 'e7e5', 'g1f3'] })
  })

  it('liest ein Matt', () => {
    const z = leseInfo('info depth 8 score mate -3 pv d8h4 g2g3')
    expect(z).toEqual({ tiefe: 8, matt: -3, pv: ['d8h4', 'g2g3'] })
  })

  it('liest die Nummer der Variante bei MultiPV', () => {
    const z = leseInfo('info depth 10 multipv 2 score cp -40 pv d7d5 g1f3')
    expect(z).toEqual({ tiefe: 10, cp: -40, pv: ['d7d5', 'g1f3'], mehrfachNr: 2 })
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
