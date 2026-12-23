import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { beurteile } from './einstufung'
import { analyse } from './testhilfe'
import { erklaereFolgezug, folgezuege, merkmale, plan, textZumGegnerzug, textZumZug } from './texte'

function stellung(...zuege: string[]) {
  const s = new Chess()
  for (const z of zuege) s.move(z)
  return s
}

describe('Text zum eigenen Zug', () => {
  it('guter Zug: sagt, was er bewirkt, in deutscher Notation', () => {
    const fen = stellung('e4', 'e5').fen()
    const u = beurteile({ fenVorher: fen, uci: 'g1f3', vorher: analyse([30, 'g1f3', 'b8c6']), nachher: analyse([-30, 'b8c6']) })
    const t = textZumZug(fen, 'g1f3', u)
    expect(t.titel).toBe('Bester Zug')
    expect(t.warum).toEqual(['Sf3 entwickelt den Springer und greift den Bauern auf e5 an.'])
    expect(t.besser).toBeNull()
  })

  it('schlechter Zug: nennt die Antwort des Gegners, das verlorene Material und den besseren Zug', () => {
    // Die Dame stellt sich ungedeckt vor den Springer c6.
    const s = stellung('e4', 'e5', 'Qf3', 'Nc6')
    const u = beurteile({
      fenVorher: s.fen(), uci: 'f3a3',
      vorher: analyse([20, 'g1e2', 'g8f6']),
      nachher: analyse([900, 'f8a3', 'b2a3']),
    })
    const t = textZumZug(s.fen(), 'f3a3', u)
    expect(t.titel).toBe('Patzer')
    expect(t.warum[0]).toBe('Darauf ist Lxa3 stark: Der Zug schlägt die Dame auf a3 und gewinnt dabei Material.')
    expect(t.warum[1]).toMatch(/verlierst du Material im Wert von etwa 6 Bauern/)
    expect(t.besser?.san).toBe('Ne2')
    expect(t.besser?.text).toContain('Entwickelt den Springer')
  })

  it('verpasstes Matt steht an erster Stelle', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
    const u = beurteile({ fenVorher: s.fen(), uci: 'h5e5', vorher: analyse(['#1', 'h5f7'], [-300, 'h5e5']), nachher: analyse([300, 'c6e5']) })
    const t = textZumZug(s.fen(), 'h5e5', u)
    expect(t.warum[0]).toBe('Du konntest im nächsten Zug matt setzen. Nach Dxe5+ geht das nicht mehr.')
    expect(t.besser?.text).toBe('Setzt sofort matt.')
  })

  it('erlaubtes Matt wird mit der richtigen Zugzahl genannt', () => {
    const s = stellung('f3', 'e5')
    const u = beurteile({ fenVorher: s.fen(), uci: 'g2g4', vorher: analyse([-60, 'e2e4']), nachher: analyse(['#1', 'd8h4']) })
    expect(textZumZug(s.fen(), 'g2g4', u).warum[0]).toBe('Nach g4 kann der Gegner im nächsten Zug matt setzen.')
  })

  it('Fehler des Gegners: verrät die Widerlegung nicht', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5')
    const u = beurteile({ fenVorher: s.fen(), uci: 'g8f6', vorher: analyse([-10, 'g7g6']), nachher: analyse(['#1', 'h5f7']) })
    const t = textZumGegnerzug(s.fen(), 'g8f6', u)
    expect(t).toContain('Patzer')
    expect(t).not.toContain('Dxf7')
  })
})

describe('Nächste Züge und Plan', () => {
  const s = stellung('e4', 'e5')
  const folge = folgezuege(s.fen(), ['g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1'])
  it('beginnt bei der aktuellen Stellung und kennt jede Zwischenstellung', () => {
    expect(folge.map((f) => f.san)).toEqual(['Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'])
    expect(folge[0].vorher).toBe(s.fen())
    expect(folge[3].vorher).toBe(folge[2].nachher)
  })
  it('erklärt einen einzelnen Zug der Folge', () => {
    expect(erklaereFolgezug(folge, 4)).toBe('Bringt den Läufer in Sicherheit.')
    expect(erklaereFolgezug(folge, 6)).toBe('Bringt den König in Sicherheit und den Turm ins Spiel.')
  })
  it('fasst die eigenen Züge zu einem Plan zusammen', () => {
    expect(plan(folge, { matt: undefined }, 'w')).toBe('Entwickle Springer und Läufer, dann bring den König mit der Rochade in Sicherheit.')
  })
  it('bei Matt ist Matt der Plan', () => {
    const m = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
    expect(plan(folgezuege(m.fen(), ['h5f7']), { matt: 1 }, 'w')).toBe('Setz matt mit Dxf7#.')
  })
  it('bricht bei einem ungültigen Zug sauber ab', () => {
    expect(folgezuege(s.fen(), ['g1f3', 'a1a5'])).toHaveLength(1)
    expect(plan([], undefined, 'w')).toBe('')
  })
})

describe('Merkmale der Stellung', () => {
  it('erkennt unentwickelte Figuren', () => {
    const spiel = stellung('e4', 'e5', 'h3', 'Nf6', 'a3', 'Nc6', 'b3', 'Bc5', 'g3', 'd6')
    expect(merkmale(spiel, 'w')[0]).toBe('Vier deiner Leichtfiguren stehen noch auf der Grundreihe.')
  })
})
