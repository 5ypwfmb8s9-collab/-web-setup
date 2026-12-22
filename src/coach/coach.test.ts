import { describe, expect, it } from 'vitest'
import { bewerteZug, formatBauern, klassifiziere } from './coach'
import type { Analysezeile } from '../engine/uci'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const nachE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'

describe('Klassifizierung', () => {
  it('ordnet Verluste den Stufen zu', () => {
    expect(klassifiziere(0, true)).toBe('bester')
    expect(klassifiziere(5, false)).toBe('bester')
    expect(klassifiziere(30, false)).toBe('gut')
    expect(klassifiziere(80, false)).toBe('ungenau')
    expect(klassifiziere(200, false)).toBe('fehler')
    expect(klassifiziere(400, false)).toBe('patzer')
  })
})

describe('Formatierung', () => {
  it('schreibt Bauern mit deutschem Komma', () => {
    expect(formatBauern(120)).toBe('+1,2')
    expect(formatBauern(-35)).toBe('−0,3')
    expect(formatBauern(0)).toBe('0,0')
  })
})

describe('Urteil zum Zug', () => {
  it('erkennt den besten Zug', () => {
    const analyse: Analysezeile = { tiefe: 10, cp: 20, pv: ['e7e5'] }
    const u = bewerteZug({
      fenVorher: START,
      zugUci: 'e2e4',
      bestzugUci: 'e2e4',
      analyseVorher: { tiefe: 10, cp: 20, pv: ['e2e4'] },
      analyseNachher: analyse,
    })
    expect(u.bewertung).toBe('bester')
    expect(u.besserZug).toBeNull()
  })

  it('nennt einen besseren Zug, wenn der gespielte schwächer war', () => {
    // Gegner-Sicht nach dem Zug: -250 für Gegner bedeutet +250 für den Spieler.
    const u = bewerteZug({
      fenVorher: START,
      zugUci: 'h2h4',
      bestzugUci: 'e2e4',
      analyseVorher: { tiefe: 10, cp: 30, pv: ['e2e4'] },
      analyseNachher: { tiefe: 10, cp: 50, pv: [] },
    })
    expect(u.besserZug).toEqual({ von: 'e2', nach: 'e4', san: 'e4' })
    expect(u.bewertung).toBe('ungenau')
    expect(u.begruendung.join(' ')).toContain('Der beste Zug wäre e4.')
  })

  it('erkennt eine Schlagdrohung des Gegners', () => {
    // Nach 1.e4 kann Schwarz nichts schlagen; Stellung mit Gegnerschlag auf e4 als pv.
    const fenNachDxe4Moeglich = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2'
    const u = bewerteZug({
      fenVorher: fenNachDxe4Moeglich,
      zugUci: 'a2a3',
      bestzugUci: 'e4d5',
      analyseVorher: { tiefe: 10, cp: 100, pv: ['e4d5'] },
      analyseNachher: { tiefe: 10, cp: -100, pv: ['d5e4'] },
    })
    expect(u.drohung).toBe('Der Gegner könnte danach deinen Bauern auf e4 schlagen.')
  })

  it('wirft bei einem Zug, der nicht zur Stellung passt', () => {
    expect(() =>
      bewerteZug({
        fenVorher: START,
        zugUci: 'e2e5',
        bestzugUci: null,
        analyseVorher: null,
        analyseNachher: null,
      }),
    ).toThrow()
  })

  it('nachE4 ist eine gültige Stellung', () => {
    expect(nachE4.split(' ')[1]).toBe('b')
  })
})
