import { describe, expect, it } from 'vitest'
import { EngineClient, positionsBefehl } from './EngineClient'

/** Nachgebauter Worker: merkt sich alle Befehle, Antworten schickt der Test von Hand. */
class TestWorker {
  befehle: string[] = []
  onmessage: ((e: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  beendet = false
  postMessage(b: string) {
    this.befehle.push(b)
  }
  terminate() {
    this.beendet = true
  }
  sag(...zeilen: string[]) {
    for (const z of zeilen) this.onmessage?.({ data: z })
  }
}

function baue() {
  const w = new TestWorker()
  return { w, engine: new EngineClient(() => w as unknown as Worker) }
}

describe('EngineClient', () => {
  it('baut den Positionsbefehl mit Zugfolge, damit Wiederholungen bekannt sind', () => {
    expect(positionsBefehl(undefined, ['e2e4', 'e7e5'])).toBe('position startpos moves e2e4 e7e5')
    expect(positionsBefehl('8/8/8/8/8/8/8/K1k5 w - - 0 1', [])).toBe('position fen 8/8/8/8/8/8/8/K1k5 w - - 0 1')
  })

  it('liefert die Varianten sortiert und den besten Zug', async () => {
    const { w, engine } = baue()
    const s = engine.suche({ zuege: [], optionen: { MultiPV: 2 }, tiefe: 10 })
    w.sag(
      'info depth 9 multipv 1 score cp 20 pv d2d4 d7d5',
      'info depth 9 multipv 2 score cp 12 pv e2e4 e7e5',
      'info depth 10 multipv 1 score cp 30 pv e2e4 c7c5',
      'info depth 10 multipv 2 score cp 15 pv d2d4 d7d5',
      'bestmove e2e4 ponder c7c5',
    )
    const e = await s.ergebnis
    expect(e?.bestzug).toBe('e2e4')
    expect(e?.varianten.map((v) => v.pv[0])).toEqual(['e2e4', 'd2d4'])
    expect(e?.tiefe).toBe(10)
  })

  it('stoppen liefert das bisher beste Ergebnis', async () => {
    const { w, engine } = baue()
    const s = engine.suche({ tiefe: 30 })
    w.sag('info depth 14 score cp 42 pv g1f3 b8c6')
    s.stoppen()
    expect(w.befehle.at(-1)).toBe('stop')
    w.sag('bestmove g1f3')
    expect((await s.ergebnis)?.varianten[0].cp).toBe(42)
  })

  it('eine gestoppte Suche in der Warteschlange wird kurz nachgeholt', async () => {
    const { w, engine } = baue()
    engine.suche({ zuege: ['e2e4'], tiefe: 20 })
    const zweite = engine.suche({ zuege: ['d2d4'], tiefe: 20, bedenkzeitMs: 3000 })
    zweite.stoppen()
    w.sag('bestmove e7e5')
    expect(w.befehle.at(-1)).toBe('go depth 10 movetime 250')
    w.sag('info depth 10 score cp 1 pv d7d5', 'bestmove d7d5')
    expect((await zweite.ergebnis)?.bestzug).toBe('d7d5')
  })

  it('verworfene Suchen melden nichts und stören die nächste Suche nicht', async () => {
    const { w, engine } = baue()
    const alt = engine.suche({ zuege: ['e2e4'], tiefe: 20 })
    const neu = engine.suche({ zuege: ['d2d4'], tiefe: 20 })
    alt.verwerfen()
    expect(await alt.ergebnis).toBeNull()
    // Die neue Suche startet erst, wenn die alte wirklich beendet ist.
    expect(w.befehle.some((b) => b.includes('d2d4'))).toBe(false)
    w.sag('info depth 3 score cp 99 pv a7a6', 'bestmove a7a6')
    expect(w.befehle.some((b) => b.includes('d2d4'))).toBe(true)
    w.sag('info depth 5 score cp 10 pv g8f6', 'bestmove g8f6')
    expect((await neu.ergebnis)?.bestzug).toBe('g8f6')
  })

  it('setzt eine Option nur, wenn sie sich ändert', async () => {
    const { w, engine } = baue()
    void engine.suche({ optionen: { MultiPV: 3 }, tiefe: 5 })
    w.sag('bestmove e2e4')
    void engine.suche({ optionen: { MultiPV: 3 }, tiefe: 5 })
    w.sag('bestmove e2e4')
    void engine.suche({ optionen: { MultiPV: 1 }, tiefe: 5 })
    expect(w.befehle.filter((b) => b.includes('MultiPV'))).toEqual([
      'setoption name MultiPV value 3',
      'setoption name MultiPV value 1',
    ])
  })

  it('meldet Zwischenstände erst, wenn alle Varianten gleich tief sind', () => {
    const { w, engine } = baue()
    const tiefen: number[] = []
    engine.suche({ optionen: { MultiPV: 2 }, tiefe: 12, beiStand: (s) => tiefen.push(s.tiefe) })
    w.sag(
      'info depth 7 multipv 1 score cp 10 pv e2e4',
      'info depth 7 multipv 2 score cp 5 pv d2d4',
      'info depth 8 multipv 1 score cp 12 pv e2e4',
      'info depth 8 multipv 2 score cp 6 pv d2d4',
    )
    expect(tiefen.filter((t) => t === 8)).toHaveLength(1)
    expect(tiefen.at(-1)).toBe(8)
  })

  it('beantwortet nach einem Ausfall alle Suchen mit null', async () => {
    const { w, engine } = baue()
    const s1 = engine.suche({ tiefe: 5 })
    const s2 = engine.suche({ tiefe: 5 })
    w.onerror?.()
    expect(await s1.ergebnis).toBeNull()
    expect(await s2.ergebnis).toBeNull()
    expect(await engine.suche({ tiefe: 5 }).ergebnis).toBeNull()
    expect(engine.hatFehler).toBe(true)
  })
})
