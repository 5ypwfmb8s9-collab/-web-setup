import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { eroeffnungDer, ladeBuch } from './buch'
import { FAMILIEN, ideeZu } from './ideen'
import daten from './buch.json'

describe('Ideen hinter den Eröffnungen', () => {
  it('jede beschriebene Eröffnung gibt es im Buch', () => {
    const familien = new Set((daten as { namen: string[] }).namen.map((n) => n.split(', ')[0]))
    expect(FAMILIEN.filter((f) => !familien.has(f))).toEqual([])
  })

  it('findet die Idee auch zu einer Unterart', () => {
    expect(ideeZu('Italienische Partie, Giuoco Piano')).toBe(ideeZu('Italienische Partie'))
    expect(ideeZu('Unbekannte Eröffnung')).toBeNull()
  })

  it('behält den letzten bekannten Namen, wenn das Buch endet', async () => {
    await ladeBuch()
    const spiel = new Chess()
    const zuege = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'h4', 'a6', 'Rh3'].map((z) => spiel.move(z))
    expect(eroeffnungDer(zuege)).toMatch(/^Italienische Partie/)
    expect(eroeffnungDer([])).toBeNull()
  })
})
