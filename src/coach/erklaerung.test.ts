import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { beschreibeZug, ideen, strategie, warumBesser } from './erklaerung'

const START = new Chess()
const zugVon = (s: Chess, uci: string) =>
  s.moves({ verbose: true }).find((z) => z.from + z.to + (z.promotion ?? '') === uci)!

describe('Coach: Ideen hinter den Zügen', () => {
  it('erklärt eine Entwicklung von der Grundreihe', () => {
    const text = beschreibeZug(START, zugVon(START, 'g1f3')).join(' ')
    expect(text).toContain('verlässt die Grundreihe')
  })

  it('erklärt einen Schlagzug mit dem echten Feld', () => {
    const s = new Chess('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')
    const text = beschreibeZug(s, zugVon(s, 'e4d5')).join(' ')
    expect(text).toContain('schlägt')
    expect(text).toContain('d5')
  })

  it('erklärt die Rochade', () => {
    const s = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5')
    expect(beschreibeZug(s, zugVon(s, 'e1g1')).join(' ')).toContain('Rochade')
  })

  it('liefert die nächsten Züge mit Zugnummer und Urheber', () => {
    const liste = ideen(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6'])
    expect(liste.map((i) => i.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(liste.map((i) => i.wer)).toEqual(['Du', 'Gegner', 'Du', 'Gegner'])
    expect(liste[0].nummer).toBe('1.')
    expect(liste[1].nummer).toBe('1…')
  })

  it('bricht ab, sobald ein Zug der Hauptvariante nicht legal ist', () => {
    const liste = ideen(START, ['e2e4', 'e2e5', 'g1f3'])
    expect(liste.map((i) => i.san)).toEqual(['e4'])
  })

  it('begründet, warum der beste Zug besser ist', () => {
    const zeilen = warumBesser(START, 'h2h4', 'e2e4')
    expect(zeilen[0]).toContain('Der bessere Zug e4')
    expect(zeilen.join(' ')).toContain('Platz in der Mitte')
  })

  it('braucht keine Begründung, wenn der gespielte Zug der beste war', () => {
    expect(warumBesser(START, 'e2e4', 'e2e4')).toEqual([])
  })

  it('nennt einen Plan mit der Zahl der Figuren auf der Grundreihe', () => {
    const saetze = strategie(START)
    expect(saetze[0]).toContain('4 leichte Figuren')
    expect(saetze.join(' ')).toContain('Zentralfeldern')
  })
})
