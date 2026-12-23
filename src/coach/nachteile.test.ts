import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { nachteile } from './nachteile'

function texte(zuege: string[], zug: string): string[] {
  const s = new Chess()
  for (const z of zuege) s.move(z)
  const m = new Chess(s.fen()).move(zug)
  return nachteile(s, m).map((n) => n.text)
}

describe('Nachteile eines Zugs', () => {
  it('frühe Dame, mit einem echten Angriff des Gegners', () => {
    expect(texte(['e4', 'c5'], 'Qh5')).toEqual(['Die Dame kommt früh heraus, und vier Leichtfiguren stehen noch auf der Grundreihe. Der Gegner kann sie mit Sf6 angreifen.'])
    // Ein Schach abwehren oder die Damen tauschen ist etwas anderes.
    expect(texte(['e4', 'd6', 'Bb5+'], 'Qd7').join(' ')).not.toContain('früh heraus')
    expect(texte(['e4', 'e5', 'Qg4'], 'Qg5').join(' ')).not.toContain('früh heraus')
  })
  it('übersehener Angriff', () => {
    expect(texte(['e4', 'Nf6'], 'a3')).toContain('Der Bauer auf e4 war schon vorher angegriffen und bleibt es.')
    // Deckt der Zug den Bauern, gibt es nichts zu beanstanden.
    expect(texte(['e4', 'Nf6'], 'd3')).toEqual([])
  })
  it('verlorene Rochade und geöffneter König', () => {
    expect(texte(['e4', 'e5'], 'Ke2')).toContain('Danach darfst du nicht mehr rochieren.')
    expect(texte(['e4', 'e5'], 'f3')).toContain('Der Zug öffnet die Diagonale zu deinem König.')
    expect(texte(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6'], 'g4')).toContain('Der Zug öffnet die Bauernmauer vor deinem König.')
  })
  it('zweimal dieselbe Figur und verstellter Bauer', () => {
    expect(texte(['Nf3', 'd5'], 'Nd4')).toContain('Du ziehst den Springer noch einmal, und drei Leichtfiguren stehen noch auf der Grundreihe.')
    expect(texte(['e4', 'e5'], 'Bd3')).toContain('Der Läufer verstellt dem Bauern auf d2 den Weg.')
  })
  it('normale Entwicklungszüge haben keinen Nachteil', () => {
    for (const z of ['Nf3', 'Nc3', 'Bc4', 'd3']) expect(texte(['e4', 'e5'], z)).toEqual([])
    expect(texte(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], 'O-O')).toEqual([])
  })
})
