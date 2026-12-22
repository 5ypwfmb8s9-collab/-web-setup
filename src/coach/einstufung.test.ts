import { describe, expect, it } from 'vitest'
import { bewerteZug } from './coach'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('Einstufung des besten Zugs', () => {
  const eingabe = (zweitCp: number | null) => ({
    fenVorher: START,
    zugUci: 'e2e4',
    bestzugUci: 'e2e4',
    analyseVorher: { tiefe: 10, cp: 30, pv: ['e2e4'] },
    analyseNachher: { tiefe: 10, cp: -30, pv: [] },
    zweitAnalyse: zweitCp === null ? null : { tiefe: 10, cp: zweitCp, pv: ['d2d4'] },
  })

  it('ist „stark“, wenn die Alternative deutlich schlechter ist', () => {
    expect(bewerteZug(eingabe(-150)).bewertung).toBe('stark')
  })

  it('bleibt „bester Zug“, wenn die Alternative fast gleich gut ist', () => {
    expect(bewerteZug(eingabe(20)).bewertung).toBe('bester')
  })

  it('bleibt „bester Zug“ ohne zweite Variante', () => {
    expect(bewerteZug(eingabe(null)).bewertung).toBe('bester')
  })

  it('nennt Brillant nie für einen Zug, der nicht der beste war', () => {
    const urteil = bewerteZug({
      ...eingabe(-300),
      zugUci: 'd2d4',
      bestzugUci: 'e2e4',
    })
    expect(urteil.bewertung).not.toBe('brillant')
    expect(urteil.bewertung).not.toBe('stark')
  })

  it('verwendet den Titel für jede Einstufung', () => {
    expect(bewerteZug(eingabe(-150)).titel).toBe('Starker Zug')
  })
})
