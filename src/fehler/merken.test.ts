import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { analysierePartie } from '../analyse/partie'
import { analyse } from '../coach/testhilfe'
import { einstellung, setzeEinstellung } from '../speicher/einstellungen'
import { merkeAusAnalyse } from './merken'

const SCHAEFER = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']
const WERTE = [
  analyse([30, 'e2e4']), analyse([-30, 'e7e5']), analyse([30, 'g1f3'], [10, 'f1c4']), analyse([-10, 'g8f6'], [-12, 'b8c6']),
  analyse([10, 'g1f3'], [-20, 'd1h5']), analyse([20, 'g7g6']), analyse(['#1', 'h5f7']),
]

describe('Fehler aus der Analyse', () => {
  it('merkt sich nur, was der Spieler selbst gezogen hat, nicht die Züge der gewählten Eröffnung', async () => {
    const a = (await analysierePartie(SCHAEFER, (i) => Promise.resolve(WERTE[i]), { farbe: 'b' }))!
    const spiel = new Chess()
    const zuege = SCHAEFER.map((u) => spiel.move({ from: u.slice(0, 2), to: u.slice(2, 4) }))
    setzeEinstellung('eigeneFehler', [])
    merkeAusAnalyse(a, zuege, 'b', 'partie-1', 6)
    expect(einstellung('eigeneFehler')).toEqual([])
    merkeAusAnalyse(a, zuege, 'b', 'partie-1')
    expect(einstellung('eigeneFehler')).toHaveLength(1)
  })
})
