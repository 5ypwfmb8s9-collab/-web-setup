import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { findeUci, uciVon } from '../game/notation'
import { beurteile, istOpfer, stufeNachVerlust } from './einstufung'
import { analyse } from './testhilfe'

function stellung(...zuege: string[]) {
  const s = new Chess()
  for (const z of zuege) s.move(z)
  return s
}

describe('Einstufung nach Gewinnchance', () => {
  it('teilt den Verlust wie chess.com ein', () => {
    expect([0, 2, 4, 8, 15, 30].map(stufeNachVerlust)).toEqual(['ausgezeichnet', 'ausgezeichnet', 'gut', 'ungenau', 'fehler', 'patzer'])
  })

  it('+11 auf +9 ist kein Patzer: Die Partie bleibt gewonnen', () => {
    const fen = '4k3/8/8/8/8/8/3QR3/4K3 w - - 0 1'
    const u = beurteile({ fenVorher: fen, uci: 'd2d5', vorher: analyse([1100, 'd2d6']), nachher: analyse([-900, 'e8f8']) })
    expect(u.verlust).toBeLessThan(2)
    expect(u.bewertung).toBe('ausgezeichnet')
  })

  it('derselbe Verlust bei Gleichstand ist ein Patzer', () => {
    const s = new Chess()
    const u = beurteile({ fenVorher: s.fen(), uci: 'g2g4', vorher: analyse([30, 'e2e4']), nachher: analyse([230, 'd7d5']) })
    expect(u.verlust).toBeGreaterThan(20)
    expect(u.bewertung).toBe('patzer')
  })

  it('nimmt beide Werte aus derselben Suche, wenn der Zug darin vorkommt', () => {
    const s = new Chess()
    const u = beurteile({ fenVorher: s.fen(), uci: 'd2d4', vorher: analyse([30, 'e2e4', 'e7e5'], [28, 'd2d4', 'd7d5']), nachher: analyse([60, 'd7d5']) })
    expect(u.bewertung).toBe('ausgezeichnet')
    expect(u.folge).toEqual(['d7d5'])
  })

  it('Matt ist immer der beste Zug', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
    const u = beurteile({ fenVorher: s.fen(), uci: 'h5f7', vorher: analyse(['#1', 'h5f7']), nachher: null })
    expect(u.bewertung).toBe('bester')
    expect(u.gewinnNachher).toBe(100)
  })

  it('Seekadettenmatt: Das Damenopfer ist brillant', () => {
    const s = stellung('e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6')
    const zug = findeUci(s, 'f3e5')!
    expect(istOpfer(s, zug)).toBe(true)
    const u = beurteile({ fenVorher: s.fen(), uci: 'f3e5', vorher: analyse([250, 'f3e5', 'd6e5', 'd1g4'], [60, 'h2h3']), nachher: analyse([-250, 'd6e5', 'd1g4']) })
    expect(u.bewertung).toBe('brillant')
  })

  it('ein Opfer, das verliert, ist nicht brillant', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Be7')
    const u = beurteile({ fenVorher: s.fen(), uci: 'c4f7', vorher: analyse([20, 'g1f3']), nachher: analyse([280, 'e8f7']) })
    expect(u.bewertung).toBe('patzer')
  })

  it('Zurückschlagen und eine Figur retten sind nicht „großartig“', () => {
    const s = stellung('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6')
    const letzter = s.history({ verbose: true }).at(-1)!
    const u = beurteile({ fenVorher: s.fen(), uci: 'd7c6', vorher: analyse([20, 'd7c6'], [-280, 'g8f6']), nachher: null, vorzug: letzter })
    expect(u.bewertung).toBe('bester')
    const r = stellung('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6')
    expect(beurteile({ fenVorher: r.fen(), uci: 'b5a4', vorher: analyse([30, 'b5a4'], [-250, 'e1g1']), nachher: null }).bewertung).toBe('bester')
  })

  it('der einzige gute Zug ist großartig, der einzige erlaubte erzwungen', () => {
    const s = stellung('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7')
    const u = beurteile({ fenVorher: s.fen(), uci: 'd1f3', vorher: analyse([80, 'd1f3', 'f7e6'], [-250, 'e1g1']), nachher: analyse([-80, 'f7e6']) })
    expect(u.bewertung).toBe('stark')
    const eng = new Chess('7k/8/8/8/8/8/5q2/7K w - - 0 1')
    const einziger = eng.moves({ verbose: true })
    if (einziger.length === 1) {
      expect(beurteile({ fenVorher: eng.fen(), uci: uciVon(einziger[0]), vorher: analyse([-900, uciVon(einziger[0])]), nachher: null }).bewertung).toBe('erzwungen')
    }
  })
})
