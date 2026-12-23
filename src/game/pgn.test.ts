import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { erstellePgn } from './pgn'
import { zugAusfuehren } from './rules'

function verlauf(zuege: [string, string][]) {
  const spiel = new Chess()
  for (const [von, nach] of zuege) zugAusfuehren(spiel, von as never, nach as never)
  return spiel.history({ verbose: true })
}

describe('PGN-Export', () => {
  it('enthält Kopfzeilen und Züge einer laufenden Partie', () => {
    const pgn = erstellePgn(verlauf([['e2', 'e4'], ['e7', 'e5']]), { stufe: 'Mittel', datum: new Date(2026, 11, 22) })
    expect(pgn).toContain('[White "Du"]')
    expect(pgn).toContain('[Black "Stockfish (Mittel)"]')
    expect(pgn).toContain('[Date "2026.12.22"]')
    expect(pgn).toContain('[Result "*"]')
    expect(pgn).toContain('1. e4 e5')
  })

  it('setzt das Ergebnis bei Schachmatt', () => {
    const pgn = erstellePgn(
      verlauf([['e2', 'e4'], ['e7', 'e5'], ['f1', 'c4'], ['b8', 'c6'], ['d1', 'h5'], ['g8', 'f6'], ['h5', 'f7']]),
      { stufe: 'Stark' },
    )
    expect(pgn).toContain('[Result "1-0"]')
    expect(pgn).toContain('1-0')
  })

  it('setzt das Ergebnis bei Remis', () => {
    const zuege: [string, string][] = [
      ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
      ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
    ]
    expect(erstellePgn(verlauf(zuege), { stufe: 'Leicht' })).toContain('[Result "1/2-1/2"]')
  })

  it('nennt den Spieler auf der richtigen Seite und wertet Aufgeben als Niederlage', () => {
    const pgn = erstellePgn(verlauf([['e2', 'e4'], ['e7', 'e5']]), { stufe: 'Leicht', farbe: 'b', aufgegeben: true })
    expect(pgn).toContain('[White "Stockfish (Leicht)"]')
    expect(pgn).toContain('[Black "Du"]')
    expect(pgn).toContain('[Result "1-0"]')
  })
})
