import { Chess } from 'chess.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analyse } from '../coach/testhilfe'
import type { Ergebnis, SuchAuftrag } from '../engine/EngineClient'
import { analyseEngine } from '../engine/engines'
import { findeUci } from '../game/notation'
import { beurteileVersuch, erklaereFehler, verwerfeVorbereitung } from './widerlegung'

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

describe('Was fehlt einem Versuch zum Matt?', () => {
  beforeEach(verwerfeVorbereitung)

  // Echte Stellungen aus „Matt vorbereiten“. Vorn steht die Lösung, dahinter der Versuch mit der Antwort des Gegners.
  const GRUNDREIHE = '2r1kb1r/pp4pp/8/3pp3/1n2b1P1/1P4B1/1P2PP2/K2R1BNR b k - 4 22'
  const LAEUFER = 'r1nqr2k/p4p1p/4pPp1/pP1pP3/1B1P4/3B3R/3Q2PP/R5K1 w - - 0 24'
  const DAME = '5rk1/p1p2ppp/Q7/3bpq2/5P1R/1N4P1/Pr5P/R4BK1 b - - 0 21'
  const BAUER = '2r3k1/p4ppp/bq2pP2/3pP3/r2N2P1/P7/1P1Q1R1P/3R2K1 w - - 3 23'
  const KOENIG = '1r3k2/p3n1p1/1b6/5p1q/1P1P4/P1PB1Pp1/1B6/4RK2 b - - 1 29'
  const ROCHADE = 'rn3rk1/1p1b1ppp/p4B2/q3p3/4P3/2b2N2/PPPQB1PP/2KR3R w - - 0 15'
  const SOFORT = '1r3k2/p3n1p1/1b6/5p2/PP1P4/2PB1Pp1/1B5q/4RK2 b - - 0 30'

  it.each<[string, string, number, string, [number | `#${number}`, ...string[]]]>([
    ['Tc6 setzt auch matt, aber langsamer. Es geht in 2 Zügen.', GRUNDREIHE, 2, 'c8c5', ['#5', 'c8c6']],
    ['Lc5 gewinnt auch, droht aber kein schnelles Matt.', LAEUFER, 2, 'd2h6', [1100, 'b4c5', 'd8d7']],
    ['Dc2 droht Df2 matt, aber De2 verhindert das.', DAME, 3, 'f5e4', [430, 'f5c2', 'a6e2']],
    ['Dh6 droht Dxg7 matt, aber der Bauer schlägt auf h6.', BAUER, 5, 'd2g5', [-900, 'd2h6', 'g7h6']],
    ['Dh6 droht Dxg7 matt, aber Lxb2+ kommt zuvor.', ROCHADE, 6, 'd2g5', [-540, 'd2h6', 'c3b2']],
    ['Dh3+ gewinnt auch, aber der König weicht nach e2 aus.', KOENIG, 2, 'h5h2', [1100, 'h5h3', 'f1e2']],
    ['Dh1+ gibt Schach, aber der König weicht nach e2 aus.', SOFORT, 1, 'h2f2', [1100, 'h2h1', 'f1e2']],
    ['Tc8 gibt kein Schach. Matt geht nur mit Schach.', SOFORT, 1, 'h2f2', [1100, 'b8c8', 'a4a5']],
  ])('%s', async (satz, fen, mattIn, loesung, versuch) => {
    stockfish(analyse([`#${mattIn}`, loesung], versuch))
    expect(await erklaereFehler(fen, zug(versuch[1], fen), 'einfach', mattIn)).toEqual([satz])
  })

  it('Ohne Drohung sagt der Coach dazu, was der Versuch kostet', async () => {
    stockfish(analyse(['#5', 'd2g5'], [-950, 'd2d3', 'a6d3']))
    const [satz, ...kosten] = await erklaereFehler(BAUER, zug('d2d3', BAUER), 'einfach', 5)
    expect(satz).toBe('Dd3 droht kein schnelles Matt.')
    expect(kosten.join(' ')).toMatch(/Lxd3.* deine Dame/)
    expect(kosten.join(' ')).not.toMatch(/Gewinnchance|Du konntest/)
  })

  it('Setzt der Gegner danach selbst matt, zählt nur das', async () => {
    const fen = '6k1/5ppp/8/8/8/5p1q/5P1P/3RR1K1 w - - 0 1'
    stockfish(analyse(['#1', 'd1d8'], ['#-1', 'd1d7', 'h3g2']))
    expect(await erklaereFehler(fen, zug('d1d7', fen), 'einfach', 1)).toEqual(['Nach Td7 setzt Dg2# matt.'])
  })

  it('Ist kein Matt gesucht, bleibt es beim allgemeinen Satz', async () => {
    stockfish(analyse(['#2', 'c8c5'], ['#5', 'c8c6']))
    expect(await erklaereFehler(GRUNDREIHE, zug('c8c6', GRUNDREIHE), 'einfach')).toEqual(['Tc6 ist spielbar, aber es gibt einen deutlich stärkeren Zug.'])
  })
})
