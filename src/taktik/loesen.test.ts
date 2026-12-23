import { describe, expect, it } from 'vitest'
import type { Raetsel } from './aufgaben'
import { ANFANG, neuesErgebnis, restZuege, stellung, weiter, werIstDran, type Ereignis, type Loesungsstand } from './loesen'

/** Schwarz zieht, Weiß setzt in zwei Zügen matt: Dd8+ Txd8, Txd8 matt. */
const RAETSEL: Raetsel = {
  id: 'test', fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 b - - 0 1', zuege: ['g8h8', 'd2d8', 'c8d8', 'd1d8'],
  wertung: 1000, gespielt: 1, themen: ['mateIn2'], tag: false,
}
function spiele(...ereignisse: Ereignis[]): Loesungsstand {
  return ereignisse.reduce((s, e) => weiter(RAETSEL, s, e), ANFANG)
}
const los: Ereignis = { art: 'naechster' }
const zug = (uci: string): Ereignis => ({ art: 'zug', uci })

describe('Aufgabe lösen', () => {
  it('beginnt mit dem Zug des Gegners, danach bist du dran', () => {
    expect(werIstDran(RAETSEL, ANFANG)).toBeNull()
    const s = spiele(los)
    expect(s.phase).toBe('du')
    expect(werIstDran(RAETSEL, s)).toBe('w')
    expect(restZuege(RAETSEL, s)).toBe(2)
  })
  it('richtiger Zug, Antwort des Gegners, zweiter richtiger Zug', () => {
    const nachErstem = spiele(los, zug('d2d8'))
    expect(nachErstem.phase).toBe('gegner')
    const fertig = [los, zug('d1d8')].reduce((s, e) => weiter(RAETSEL, s, e), nachErstem)
    expect(fertig.phase).toBe('fertig')
    expect(fertig.zuege.at(-1)?.san).toBe('Rxd8#')
  })
  it('ein falscher Zug wird gezeigt, zurückgenommen und darf wiederholt werden', () => {
    const falsch = spiele(los, zug('d2d3'))
    expect(falsch).toMatchObject({ phase: 'falsch', fehler: 1, falsch: { san: 'Qd3' } })
    const zurueck = weiter(RAETSEL, falsch, { art: 'zuruecknehmen' })
    expect(zurueck).toMatchObject({ phase: 'du', falsch: null, letzterFehler: { san: 'Qd3' } })
    expect(stellung(RAETSEL, zurueck)).toBe(stellung(RAETSEL, spiele(los)))
    expect(weiter(RAETSEL, zurueck, zug('d2d8'))).toMatchObject({ phase: 'gegner', letzterFehler: null })
  })
  it('jedes Matt löst die Aufgabe, auch wenn es ein anderes ist', () => {
    const r: Raetsel = { ...RAETSEL, fen: '7k/5ppp/8/8/8/8/8/R2QK3 b - - 0 1', zuege: ['h8g8', 'a1a8'] }
    const s = weiter(r, weiter(r, ANFANG, los), zug('d1d8'))
    expect(s).toMatchObject({ phase: 'fertig', fehler: 0 })
  })
  it('zeigt auf Wunsch die Lösung bis zum Ende', () => {
    let s = spiele(los, { art: 'loesung' })
    expect(s).toMatchObject({ phase: 'zeigen', aufgedeckt: true })
    for (let i = 0; i < 3; i++) s = weiter(RAETSEL, s, los)
    expect(s.phase).toBe('fertig')
    expect(s.zuege).toHaveLength(4)
  })
  it('nimmt keine illegalen Züge an und keine Züge, wenn man nicht dran ist', () => {
    const s = spiele(los)
    expect(weiter(RAETSEL, s, zug('d2e4'))).toBe(s)
    expect(weiter(RAETSEL, ANFANG, zug('d2d8'))).toBe(ANFANG)
  })
})

describe('Wertung', () => {
  const folge = (...ereignisse: Ereignis[]) => {
    const ergebnisse = []
    let s = ANFANG
    for (const e of ereignisse) {
      const neu = weiter(RAETSEL, s, e)
      ergebnisse.push(neuesErgebnis(s, neu))
      s = neu
    }
    return ergebnisse.filter((x) => x !== null)
  }
  it('zählt jede Aufgabe genau einmal', () => {
    expect(folge(los, zug('d2d8'), los, zug('d1d8'))).toEqual(['geloest'])
    expect(folge(los, zug('d2d3'), { art: 'zuruecknehmen' }, zug('d2d4'), { art: 'zuruecknehmen' }, zug('d2d8'), los, zug('d1d8'))).toEqual(['falsch'])
    expect(folge(los, { art: 'tipp' }, zug('d2d8'), los, zug('d1d8'))).toEqual(['hilfe'])
    expect(folge(los, { art: 'loesung' }, los, los, los)).toEqual(['falsch'])
  })
})
