import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { KAPITEL, LEKTIONEN } from './daten'

function zugPruefen(fen: string, uci: string) {
  const spiel = new Chess(fen)
  const z = spiel.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length === 5 ? uci[4] : undefined,
  } as never)
  return { spiel, zug: z }
}

describe('Lektionen: Aufbau', () => {
  it('enthält genau 20 Lektionen mit fortlaufenden Nummern', () => {
    expect(LEKTIONEN).toHaveLength(20)
    expect(LEKTIONEN.map((l) => l.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
  })

  it('ordnet jede Lektion einem bekannten Kapitel zu und hat Text und Aufgaben', () => {
    for (const l of LEKTIONEN) {
      expect(KAPITEL).toContain(l.kapitel)
      expect(l.text.length).toBeGreaterThan(0)
      expect(l.aufgaben.length).toBeGreaterThan(0)
    }
  })

  it('verwendet jede Stellung als gültige FEN', () => {
    for (const l of LEKTIONEN) {
      for (const a of l.aufgaben) {
        expect(() => new Chess(a.fen)).not.toThrow()
      }
    }
  })
})

describe('Lektionen: Lösungen auf dem Brett', () => {
  for (const l of LEKTIONEN) {
    for (const [i, a] of l.aufgaben.entries()) {
      it(`Lektion ${l.id}.${i + 1}: jede Lösung ist legal und erfüllt die Bedingung`, () => {
        expect(a.loesungen.length).toBeGreaterThan(0)
        for (const uci of a.loesungen) {
          const { spiel, zug } = zugPruefen(a.fen, uci)
          expect(zug, `Lösung ${uci} ist nicht legal`).toBeTruthy()
          if (a.erwartet === 'matt') expect(spiel.isCheckmate(), `${uci} ist kein Matt`).toBe(true)
          if (a.erwartet === 'schach') expect(spiel.inCheck(), `${uci} ist kein Schach`).toBe(true)
        }
      })

      it(`Lektion ${l.id}.${i + 1}: Fehlzüge sind legal und haben die beschriebene Wirkung`, () => {
        for (const f of a.falsch ?? []) {
          const { spiel, zug } = zugPruefen(a.fen, f.zug)
          expect(zug, `Fehlzug ${f.zug} ist nicht legal`).toBeTruthy()
          expect(a.loesungen).not.toContain(f.zug)
          if (f.erwartet === 'patt') expect(spiel.isStalemate(), `${f.zug} ist kein Patt`).toBe(true)
        }
      })
    }
  }
})
