import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { findeUci, sanDeutsch, sanTeile, spieleUci, teileUci, uciVon, zugNummer } from './notation'

describe('Deutsche Notation', () => {
  it('übersetzt Figurenbuchstaben', () => {
    expect(sanDeutsch('Nf3')).toBe('Sf3')
    expect(sanDeutsch('Bxc6+')).toBe('Lxc6+')
    expect(sanDeutsch('Rad1')).toBe('Tad1')
    expect(sanDeutsch('Qh7#')).toBe('Dh7#')
    expect(sanDeutsch('exd8=Q+')).toBe('exd8=D+')
    expect(sanDeutsch('Kf1')).toBe('Kf1')
  })
  it('lässt Bauernzüge auf der b-Linie unverändert und schreibt die Rochade mit Nullen', () => {
    expect(sanDeutsch('bxc3')).toBe('bxc3')
    expect(sanDeutsch('b4')).toBe('b4')
    expect(sanDeutsch('O-O-O')).toBe('0-0-0')
    expect(sanDeutsch('O-O+')).toBe('0-0+')
  })
  it('trennt Figur und Rest', () => {
    expect(sanTeile('Nbd7')).toEqual({ figur: 'n', rest: 'bd7' })
    expect(sanTeile('exd8=Q')).toEqual({ figur: 'p', rest: 'exd8=D' })
    expect(sanTeile('O-O')).toEqual({ figur: 'k', rest: '0-0' })
  })
})

describe('UCI-Züge', () => {
  it('findet legale Züge, ohne sie auszuführen', () => {
    const spiel = new Chess()
    expect(findeUci(spiel, 'g1f3')?.san).toBe('Nf3')
    expect(findeUci(spiel, 'g1g3')).toBeNull()
    expect(spiel.history()).toHaveLength(0)
  })
  it('spielt Umwandlungen und meldet illegale Züge mit null', () => {
    const spiel = new Chess('7k/P7/8/8/8/8/8/K7 w - - 0 1')
    expect(spieleUci(spiel, 'a7a8q')?.san).toBe('a8=Q+')
    expect(spieleUci(spiel, 'a1a3')).toBeNull()
    expect(teileUci('a7a8q')).toEqual({ von: 'a7', nach: 'a8', umwandlung: 'q' })
    expect(uciVon({ from: 'e2', to: 'e4' })).toBe('e2e4')
  })
  it('zählt Zugnummern auch bei Schwarz am Zug', () => {
    expect([0, 1, 2, 3].map((i) => zugNummer(i))).toEqual(['1.', '1…', '2.', '2…'])
    expect([0, 1, 2].map((i) => zugNummer(i, 12, 'b'))).toEqual(['12…', '13.', '13…'])
  })
})
