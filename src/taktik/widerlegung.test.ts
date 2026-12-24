import { Chess } from 'chess.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analyse } from '../coach/testhilfe'
import type { Ergebnis, SuchAuftrag } from '../engine/EngineClient'
import { analyseEngine } from '../engine/engines'
import { findeUci } from '../game/notation'
import { beurteileVersuch, verwerfeVorbereitung } from './widerlegung'

vi.mock('../engine/engines', () => ({ analyseEngine: { suche: vi.fn() } }))

const START = new Chess().fen()
const zug = (uci: string, fen = START) => findeUci(new Chess(fen), uci)!

/** Stockfish-Ersatz: beantwortet die Suchen der Reihe nach und merkt sich, was verlangt wurde. */
function stockfish(...antworten: (Ergebnis | null | Promise<Ergebnis | null>)[]) {
  const suchen: { auftrag: SuchAuftrag; stoppen: ReturnType<typeof vi.fn> }[] = []
  vi.mocked(analyseEngine.suche).mockImplementation((auftrag) => {
    const stoppen = vi.fn()
    const antwort = Promise.resolve(antworten[suchen.length] ?? null)
    suchen.push({ auftrag, stoppen })
    return { ergebnis: antwort, stoppen, verwerfen: vi.fn() }
  })
  return suchen
}

describe('Wie gut ist ein Versuch?', () => {
  beforeEach(verwerfeVorbereitung)

  it('Gehört er zu den berechneten Varianten, steht das Urteil ohne weitere Suche fest', async () => {
    const suchen = stockfish(analyse([30, 'e2e4'], [28, 'd2d4'], [-250, 'g2g4']))
    expect((await beurteileVersuch(START, zug('d2d4')))?.bewertung).toBe('ausgezeichnet')
    expect((await beurteileVersuch(START, zug('g2g4')))?.bewertung).toBe('patzer')
    expect(suchen).toHaveLength(1)
  })

  it('Sonst rechnet Stockfish nach und hört auf, sobald das Urteil feststeht', async () => {
    let fertig: (e: Ergebnis) => void = () => {}
    const suchen = stockfish(analyse([30, 'e2e4']), new Promise((r) => { fertig = r }))
    const urteil = beurteileVersuch(START, zug('a2a3'))
    await vi.waitFor(() => expect(suchen).toHaveLength(2))
    const stand = (tiefe: number) => suchen[1].auftrag.beiStand!({ ...analyse([0, 'e7e5']), tiefe })
    stand(11)
    stand(12)
    expect(suchen[1].stoppen).not.toHaveBeenCalled()
    stand(13)
    expect(suchen[1].stoppen).toHaveBeenCalled()
    fertig(analyse([0, 'e7e5']))
    expect((await urteil)?.bewertung).toBe('gut')
  })

  it('Fällt Stockfish dabei aus, gibt es kein Urteil statt eines geratenen', async () => {
    stockfish(analyse([30, 'e2e4']), null)
    expect(await beurteileVersuch(START, zug('a2a3'))).toBeNull()
  })

  it('Ein Patt verpasst den Sieg, dafür braucht es keine Suche', async () => {
    const fen = '7k/8/8/6Q1/8/8/8/K7 w - - 0 1'
    const suchen = stockfish(analyse([900, 'a1b2']))
    expect((await beurteileVersuch(fen, zug('g5g6', fen)))?.bewertung).toBe('verpasst')
    expect(suchen).toHaveLength(1)
  })
})
