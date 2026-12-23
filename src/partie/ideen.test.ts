import { describe, expect, it } from 'vitest'
import { STARTSTELLUNG } from '../game/rules'
import { analyse } from '../coach/testhilfe'
import { ideenAus, lageText, wertText } from './ideen'

describe('Ideen aus den Varianten von Stockfish', () => {
  it('zeigt nur Züge, die fast so gut sind wie der beste', () => {
    const { ideen, hinweis } = ideenAus(STARTSTELLUNG, analyse([35, 'e2e4', 'e7e5'], [20, 'd2d4'], [-180, 'f2f3']))
    expect(ideen.map((i) => i.folge[0].san)).toEqual(['e4', 'd4'])
    expect(ideen[0].folge).toHaveLength(2)
    expect(hinweis).toBeNull()
  })
  it('sagt es, wenn alle anderen Züge deutlich schwächer sind', () => {
    const { ideen, hinweis } = ideenAus(STARTSTELLUNG, analyse([35, 'e2e4'], [-300, 'f2f3']))
    expect(ideen).toHaveLength(1)
    expect(hinweis).toBe('Alle anderen Züge sind deutlich schwächer.')
  })
  it('nennt neben einem Matt keinen Zug, der nur gewinnt', () => {
    const { ideen } = ideenAus('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', analyse(['#1', 'a1a8'], [900, 'a1a7']))
    expect(ideen.map((i) => i.folge[0].san)).toEqual(['Ra8#'])
  })
  it('erkennt den einzigen erlaubten Zug', () => {
    expect(ideenAus('k7/8/1K6/8/8/8/8/1R6 b - - 0 1', analyse([-900, 'a8b8'])).hinweis).toBe('Das ist dein einziger erlaubter Zug.')
  })
})

describe('Bewertung in Worten', () => {
  it('schreibt Matt und Vorteil verständlich', () => {
    expect(wertText({ matt: 3 })).toBe('Matt in 3')
    expect(wertText({ matt: -2 })).toBe('Matt gegen dich in 2')
    expect(wertText({ cp: -120 })).toBe('−1,2')
    expect([99, 80, 65, 50, 35, 10, 1].map(lageText)).toEqual([
      'Du stehst auf Gewinn', 'Du stehst klar besser', 'Du stehst besser', 'Ausgeglichen',
      'Stockfish steht besser', 'Stockfish steht klar besser', 'Stockfish steht auf Gewinn',
    ])
  })
})
