import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { klangZuZug } from './ton'

const klang = (fen: string, zug: string) => klangZuZug(new Chess(fen).move(zug))

describe('Klang zum Zug', () => {
  it('unterscheidet Zug, Schlagen, Rochade, Schach, Umwandlung und Matt', () => {
    expect(klang('4k3/8/8/8/8/8/4P3/4K2R w K - 0 1', 'e4')).toBe('zug')
    expect(klang('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5')).toBe('schlagen')
    expect(klang('4k3/8/8/8/8/8/4P3/4K2R w K - 0 1', 'O-O')).toBe('rochade')
    expect(klang('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8+')).toBe('schach')
    expect(klang('8/P7/8/8/8/8/2k5/4K3 w - - 0 1', 'a8=Q')).toBe('umwandlung')
    expect(klang('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'Ra8#')).toBe('schlagen')
  })
})
