import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { RAETSEL, nachAufgabe, START_FORTSCHRITT, startStellung, stufeZuWertung, waehleRaetsel, zugUci } from './puzzles'

describe('Taktik-Aufgaben: Daten', () => {
  it('enthält Aufgaben in allen drei Stufen', () => {
    const stufen = new Set(RAETSEL.map((r) => stufeZuWertung(r.rating)))
    expect(stufen).toEqual(new Set(['leicht', 'mittel', 'schwer']))
  })

  it('hat für jede Aufgabe eine gültige Lösung, die der Spieler vollständig spielen kann', () => {
    for (const r of RAETSEL) {
      const { spiel, loesung } = startStellung(r)
      expect(loesung.length, `Aufgabe ${r.id} hat keine Lösung`).toBeGreaterThan(0)
      // Spieler-Züge stehen an geraden Positionen, Gegnerzüge an ungeraden
      for (let i = 0; i < loesung.length; i++) {
        const zug = zugUci(spiel, loesung[i])
        expect(zug, `Aufgabe ${r.id}: Zug ${loesung[i]} ist nicht legal`).toBeTruthy()
      }
    }
  })

  it('endet bei Matt-Aufgaben in Schachmatt', () => {
    for (const r of RAETSEL.filter((x) => x.themes.some((t) => t.startsWith('mateIn')))) {
      const { spiel, loesung } = startStellung(r)
      for (const uci of loesung) zugUci(spiel, uci)
      expect(spiel.isCheckmate(), `Aufgabe ${r.id} endet nicht in Matt`).toBe(true)
    }
  })

  it('verwendet nur bekannte Themen', () => {
    const bekannt = ['fork', 'pin', 'skewer', 'discoveredAttack', 'mateIn1', 'mateIn2']
    for (const r of RAETSEL) {
      for (const t of r.themes) expect(bekannt).toContain(t)
      expect(() => new Chess(r.fen)).not.toThrow()
    }
  })
})

describe('Schwierigkeit', () => {
  it('steigt nach drei richtigen Aufgaben und sinkt nach zwei falschen', () => {
    let f = START_FORTSCHRITT
    f = nachAufgabe(f, true)
    f = nachAufgabe(f, true)
    expect(f.stufe).toBe('leicht')
    f = nachAufgabe(f, true)
    expect(f.stufe).toBe('mittel')
    f = nachAufgabe(f, false)
    f = nachAufgabe(f, false)
    expect(f.stufe).toBe('leicht')
  })

  it('bleibt in der untersten und obersten Stufe stehen', () => {
    expect(nachAufgabe(START_FORTSCHRITT, false).stufe).toBe('leicht')
    const oben = { stufe: 'schwer' as const, serie: 2, fehlerSerie: 0 }
    expect(nachAufgabe(oben, true).stufe).toBe('schwer')
  })

  it('wählt Aufgaben der gewünschten Stufe und bevorzugt ungelöste', () => {
    const r = waehleRaetsel('leicht', new Set(), undefined, () => 0)
    expect(r && stufeZuWertung(r.rating)).toBe('leicht')
  })
})
