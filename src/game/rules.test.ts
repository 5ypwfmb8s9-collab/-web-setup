import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { baueSpiel, spielende, zugAusfuehren, zugPruefen, zielfelder } from './rules'

function spielen(zuege: [string, string][]) {
  const spiel = new Chess()
  for (const [von, nach] of zuege) {
    const z = zugAusfuehren(spiel, von as never, nach as never, 'q')
    if (!z) throw new Error(`Zug ${von}${nach} ist nicht legal`)
  }
  return spiel
}

describe('Legale Züge und Sonderregeln', () => {
  it('zeigt die Zielfelder eines Springers an', () => {
    const ziele = zielfelder(new Chess(), 'g1')
    expect(ziele.sort()).toEqual(['f3', 'h3'])
  })

  it('lehnt einen illegalen Zug ab und verändert die Stellung nicht', () => {
    const spiel = new Chess()
    const vorher = spiel.fen()
    expect(zugAusfuehren(spiel, 'e2', 'e5')).toBeNull()
    expect(spiel.fen()).toBe(vorher)
  })

  it('erkennt die Rochade und führt sie aus', () => {
    const spiel = spielen([
      ['e2', 'e4'], ['e7', 'e5'],
      ['g1', 'f3'], ['b8', 'c6'],
      ['f1', 'c4'], ['f8', 'c5'],
    ])
    expect(zugPruefen(spiel, 'e1', 'g1').legal).toBe(true)
    const z = zugAusfuehren(spiel, 'e1', 'g1')
    expect(z?.flags).toContain('k')
    expect(spiel.get('f1')).toEqual({ type: 'r', color: 'w' })
  })

  it('führt en passant aus', () => {
    const spiel = spielen([
      ['e2', 'e4'], ['a7', 'a6'],
      ['e4', 'e5'], ['d7', 'd5'],
    ])
    const z = zugAusfuehren(spiel, 'e5', 'd6')
    expect(z?.flags).toContain('e')
    expect(spiel.get('d5')).toBeUndefined()
  })

  it('verlangt beim Umwandeln eine Auswahl', () => {
    const spiel = new Chess('8/P7/8/8/8/8/8/k1K5 w - - 0 1')
    expect(zugPruefen(spiel, 'a7', 'a8')).toEqual({ legal: true, umwandlungNoetig: true })
    expect(zugAusfuehren(spiel, 'a7', 'a8')).toBeNull()
    const z = zugAusfuehren(spiel, 'a7', 'a8', 'n')
    expect(z?.promotion).toBe('n')
  })
})

describe('Spielende', () => {
  it('erkennt Schachmatt (Schäfermatt in vier Zügen)', () => {
    const spiel = spielen([
      ['e2', 'e4'], ['e7', 'e5'],
      ['f1', 'c4'], ['b8', 'c6'],
      ['d1', 'h5'], ['g8', 'f6'],
      ['h5', 'f7'],
    ])
    const ende = spielende(spiel)
    expect(ende).toEqual({ ende: true, ergebnis: 'matt', text: 'Schachmatt – Weiß gewinnt.' })
  })

  it('erkennt Patt', () => {
    const spiel = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
    expect(spielende(spiel)).toMatchObject({ ende: true, ergebnis: 'remis' })
    expect(spielende(new Chess('k7/8/1Q6/8/8/8/8/7K b - - 0 1'))).toMatchObject({ ende: true, ergebnis: 'remis' })
  })

  it('erkennt unzureichendes Material', () => {
    const spiel = new Chess('8/8/8/4k3/8/8/8/4K3 w - - 0 1')
    expect(spielende(spiel)).toEqual({
      ende: true,
      ergebnis: 'remis',
      text: 'Remis durch unzureichendes Material.',
    })
  })

  it('erkennt dreifache Stellungswiederholung', () => {
    const zuege = [
      ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
      ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
    ] as [string, string][]
    const spiel = new Chess()
    for (const [von, nach] of zuege) zugAusfuehren(spiel, von as never, nach as never)
    expect(spielende(spiel)).toEqual({
      ende: true,
      ergebnis: 'remis',
      text: 'Remis durch dreifache Stellungswiederholung.',
    })
  })

  it('meldet ein laufendes Spiel als offen', () => {
    expect(spielende(new Chess())).toEqual({ ende: false })
  })
})

describe('Verlauf neu aufbauen', () => {
  it('baut die Stellung aus der Zugliste wieder auf', () => {
    const spiel = spielen([['e2', 'e4'], ['e7', 'e5']])
    const neu = baueSpiel(spiel.history({ verbose: true }))
    expect(neu.fen()).toBe(spiel.fen())
  })
})
