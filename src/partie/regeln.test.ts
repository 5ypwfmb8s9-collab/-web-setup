import { describe, expect, it } from 'vitest'
import { Chess, type Square } from 'chess.js'
import { STARTSTELLUNG } from '../game/rules'
import { warumUnerlaubt } from './regeln'

describe('Begründung für unerlaubte Züge', () => {
  it('nennt den passenden Grund', () => {
    expect(warumUnerlaubt(STARTSTELLUNG, 'b1', 'b3')).toContain('Springer zieht')
    expect(warumUnerlaubt(STARTSTELLUNG, 'a1', 'a2')).toContain('eigene Figur')
    expect(warumUnerlaubt('4k3/8/8/8/4r3/8/4B3/4K3 w - - 0 1', 'e2', 'd3')).toContain('gefesselt')
    expect(warumUnerlaubt('4k3/8/8/8/4r3/8/3P4/4K3 w - - 0 1', 'd2', 'd3')).toContain('Schach')
    expect(warumUnerlaubt('4k3/8/8/8/3r4/8/8/4K3 w - - 0 1', 'e1', 'd1')).toContain('Auf d1')
    expect(warumUnerlaubt('4k3/8/8/8/8/8/8/4KB1R w K - 0 1', 'e1', 'g1')).toContain('Zwischen')
    expect(warumUnerlaubt('4k3/8/8/8/8/8/8/4K2R w - - 0 1', 'e1', 'g1')).toContain('schon gezogen')
    expect(warumUnerlaubt('4kr2/8/8/8/8/8/8/4K2R w K - 0 1', 'e1', 'g1')).toContain('angegriffenes Feld')
  })
  it('hat für jeden unmöglichen Zug eine Antwort, nie einen leeren Text', () => {
    const spiel = new Chess('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4')
    const felder = spiel.board().flatMap((z, i) => z.map((_, j) => ('abcdefgh'[j] + (8 - i)) as Square))
    for (const f of spiel.board().flat().filter((x) => x?.color === 'w')) {
      const legal = spiel.moves({ square: f!.square, verbose: true }).map((z) => z.to as string)
      for (const nach of felder) {
        if (nach === f!.square || legal.includes(nach)) continue
        expect(warumUnerlaubt(spiel.fen(), f!.square, nach).length).toBeGreaterThan(10)
      }
    }
  })
})
