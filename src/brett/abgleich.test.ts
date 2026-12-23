import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { STARTSTELLUNG } from '../game/rules'
import { ersterAbgleich, figurenAus, gleicheAb } from './abgleich'

const wer = (a: ReturnType<typeof ersterAbgleich>, feld: string) => a.figuren.find((f) => f.feld === feld)!

function nach(fen: string, ...zuege: string[]) {
  const spiel = new Chess(fen)
  const vorher = ersterAbgleich(fen)
  for (const z of zuege) spiel.move(z)
  return { vorher, nachher: gleicheAb(vorher, spiel.fen()) }
}

describe('Abgleich zweier Stellungen', () => {
  it('eine ziehende Figur bleibt dasselbe Element', () => {
    const { vorher, nachher } = nach(STARTSTELLUNG, 'e4')
    expect(wer(nachher, 'e4').id).toBe(wer(vorher, 'e2').id)
    expect(nachher.figuren).toHaveLength(32)
    expect(nachher.geschlagen).toHaveLength(0)
  })

  it('beim Schlagen bleibt die geschlagene Figur kurz sichtbar', () => {
    const { vorher, nachher } = nach('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5')
    expect(wer(nachher, 'd5').id).toBe(wer(vorher, 'e4').id)
    expect(nachher.geschlagen.map((f) => f.id)).toEqual([wer(vorher, 'd5').id])
  })

  it('en passant entfernt den Bauern neben dem Zielfeld', () => {
    const { vorher, nachher } = nach('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6')
    expect(wer(nachher, 'd6').id).toBe(wer(vorher, 'e5').id)
    expect(nachher.geschlagen.map((f) => f.feld)).toEqual(['d5'])
  })

  it('Rochade bewegt König und Turm', () => {
    const { vorher, nachher } = nach('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O')
    expect(wer(nachher, 'g1').id).toBe(wer(vorher, 'e1').id)
    expect(wer(nachher, 'f1').id).toBe(wer(vorher, 'h1').id)
  })

  it('Umwandlung: Der Bauer wird zur neuen Figur, auch rückwärts und beim Schlagen', () => {
    const { vorher, nachher } = nach('3rk3/2P5/8/8/8/8/8/4K3 w - - 0 1', 'cxd8=Q')
    expect(wer(nachher, 'd8')).toMatchObject({ id: wer(vorher, 'c7').id, art: 'q' })
    const zurueck = gleicheAb(nachher, vorher.fen)
    expect(wer(zurueck, 'c7')).toMatchObject({ id: wer(vorher, 'c7').id, art: 'p' })
    expect(zurueck.figuren).toHaveLength(4)
  })

  it('die Reihenfolge der Elemente bleibt nach Kennung sortiert', () => {
    let a = ersterAbgleich(STARTSTELLUNG)
    const spiel = new Chess()
    let n = 7
    for (let i = 0; i < 120 && !spiel.isGameOver(); i++) {
      const zuege = spiel.moves()
      n = (n * 16807) % 2147483647
      spiel.move(zuege[n % zuege.length])
      a = gleicheAb(a, spiel.fen())
      const ids = a.figuren.map((f) => f.id)
      expect(ids).toEqual([...ids].sort((x, y) => x - y))
      expect(new Set(ids).size).toBe(ids.length)
      // Das Brett zeigt immer genau die Stellung.
      const soll = figurenAus(spiel.fen()).map((f) => f.farbe + f.art + f.feld).sort()
      expect(a.figuren.map((f) => f.farbe + f.art + f.feld).sort()).toEqual(soll)
    }
  })

  it('ein Zugpaar auf einmal (Zug zurück) ordnet beide Figuren richtig zu', () => {
    const { vorher, nachher } = nach(STARTSTELLUNG, 'e4', 'e5')
    const zurueck = gleicheAb(nachher, STARTSTELLUNG)
    expect(wer(zurueck, 'e2').id).toBe(wer(vorher, 'e2').id)
    expect(wer(zurueck, 'e7').id).toBe(wer(vorher, 'e7').id)
  })
})
