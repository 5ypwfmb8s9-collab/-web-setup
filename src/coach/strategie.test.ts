import { describe, expect, it } from 'vitest'
import { Chess, type Move } from 'chess.js'
import type { Analysezeile } from '../engine/uci'
import { absicht, besterZug, stellungFuerDrohung } from './bester'
import { aussicht, kurs, ziele, type Kurs } from './strategie'

const zeile = (cp: number, pv: string): Analysezeile => ({ tiefe: 18, cp, pv: pv.split(' ') })
const matt = (n: number, pv: string): Analysezeile => ({ tiefe: 18, matt: n, pv: pv.split(' ') })
/** Die Stellung nach einer Zugfolge samt letztem Zug. */
function nach(zuege: string): { fen: string; vorzug: Move } {
  const spiel = new Chess()
  let vorzug!: Move
  for (const z of zuege.split(' ')) vorzug = spiel.move({ from: z.slice(0, 2), to: z.slice(2, 4), promotion: z[4] })
  return { fen: spiel.fen(), vorzug }
}
const text = (k: Kurs | null) => k?.ziel?.schritte.map((s) => `${s.erledigt ? '✓' : '○'} ${s.text}`)

describe('Kurs in der Eröffnung', () => {
  const { fen, vorzug } = nach('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6')
  const varianten = [zeile(20, 'd2d3 f8c5 c2c3 a7a6 e1g1 d7d6'), zeile(5, 'd2d4 e5d4 e1g1 f6e4')]

  it('nennt zuerst die Gefahr und dann das Ziel dahinter', () => {
    const k = kurs(fen, varianten, vorzug)!
    expect(k.zuerst).toMatchObject({ art: 'abwehr', titel: 'Den Bauern auf e4 retten' })
    expect(k.ziel).toMatchObject({ art: 'entwicklung', titel: 'Alle Figuren ins Spiel bringen' })
    expect(text(k)).toEqual(['✓ Bauer im Zentrum', '○ Noch zwei Springer und Läufer entwickeln', '○ Rochieren', '○ Türme verbinden'])
  })

  it('zeigt als Weg nur spätere Züge, die dem Ziel dienen', () => {
    expect(kurs(fen, varianten, vorzug)?.wege).toEqual([{ von: 'e1', nach: 'g1' }])
  })
})

describe('Kurs im Mittelspiel', () => {
  it('setzt den Turm auf die offene Linie', () => {
    const k = kurs('3r2k1/pp3ppp/2n2n2/8/8/2N2N2/PP3PPP/R5K1 w - - 0 20', [zeile(-150, 'a1c1 h7h6 h2h3 a7a6 c1c2 b7b5')])!
    expect(k.ziel?.id).toBe('linie:c')
    expect(k.ziel?.warum).toContain('Auf der c-Linie steht kein Bauer mehr.')
    expect(text(k)?.[0]).toBe('○ Turm nach c1')
  })

  it('bringt den Springer auf einen Außenposten, den kein Bauer angreifen kann', () => {
    const k = kurs('r2q1rk1/pp3ppp/2np1n2/4p3/4P3/2NP4/PPP2PPP/R2Q1RK1 w - - 0 12', [zeile(60, 'c3d5 f6d5 e4d5 c6e7 c2c4 b7b6'), zeile(55, 'c3d5 a7a6 c2c4 f6d5')])!
    expect(k.ziel?.id).toBe('aussenposten:d5')
    expect(k.ziel?.warum).toBe('Auf d5 kann ihn kein Bauer vertreiben, und dein Bauer auf e4 deckt ihn. So ein Feld heißt Außenposten.')
  })

  it('greift einen vereinzelten Bauern an', () => {
    const k = kurs('3r1rk1/pp3ppp/2n2n2/3p4/8/2N2N2/PP2PPPP/3R1RK1 w - - 0 16', [zeile(70, 'd1d2 h7h6 f1d1 a7a6 h2h3 b7b5')])!
    expect(k.ziel?.id).toBe('schwach:d5')
    expect(k.ziel?.warum).toContain('vereinzelt')
    expect(k.ziel?.felder).toEqual(['d5'])
  })

  it('tauscht bei Materialvorsprung Figuren', () => {
    const k = kurs('3r4/pp2kppp/8/8/8/2B1N3/PP3PPP/3R2K1 w - - 0 25', [zeile(700, 'd1d8 e7d8 g1f1 d8d7 f1e2 b7b5')])!
    expect(k.ziel?.art).toBe('tauschen')
    expect(k.ziel?.warum).toContain('Du hast einen Läufer und einen Springer mehr.')
  })
})

describe('Kurs im Endspiel', () => {
  it('lässt den Freibauern laufen', () => {
    const k = kurs('8/5pk1/6p1/1P6/8/6P1/5PK1/8 w - - 0 40', [zeile(900, 'b5b6 g7f6 b6b7 f6e5 b7b8q e5d5')])!
    expect(k.ziel?.id).toBe('freibauer:b')
  })

  it('bringt den König nach vorn', () => {
    const k = kurs('8/5pkp/6p1/8/8/6P1/5P1P/6K1 w - - 0 40', [zeile(0, 'g1g2 g7f6 g2f3 f6e5 f3e3 f7f5')])!
    expect(k.ziel?.art).toBe('koenigaktiv')
    expect(k.ziel?.merke).toBe('Im Endspiel ist der König eine starke Figur. Bring ihn in die Mitte.')
  })
})

describe('Kurs allgemein', () => {
  it('Matt geht vor allem anderen', () => {
    const k = kurs('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 30', [matt(1, 'd1d8')])!
    expect(k.zuerst).toBeNull()
    expect(k.ziel).toMatchObject({ art: 'matt', titel: 'Matt setzen', warum: 'Td8# beendet die Partie sofort.' })
  })

  it('bleibt beim alten Ziel, solange die Variante es weiter verfolgt', () => {
    const fen = 'r2q1rk1/pp2bppp/2n1bn2/3p4/8/2NBBN2/PP3PPP/R2Q1RK1 w - - 0 12'
    const v = [zeile(30, 'a1c1 a8c8 h2h3 h7h6 d3b1 f8e8')]
    const frei = kurs(fen, v)!.ziel!.id
    const alle = ziele(fen, v).filter((z) => z.stuetze >= 0.4)
    for (const z of alle) {
      const k = kurs(fen, v, null, z.ziel.id)!
      // Das alte Ziel gewinnt, wenn es nicht weit hinter dem besten liegt.
      if (alle[0].punkte - z.punkte < 1.2) expect(k.ziel?.id).toBe(z.ziel.id)
      else expect(k.ziel?.id).toBe(frei)
    }
  })

  it('sagt nichts ohne Variante', () => {
    expect(kurs(new Chess().fen(), [])).toBeNull()
  })
})

describe('Wohin das führt', () => {
  it('zählt Zurückschlagen nicht als Gewinn', () => {
    const { fen, vorzug } = nach('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6')
    expect(aussicht(fen, 'd7c6 b1c3 f7f6 d2d3 f8d6'.split(' '), 'b', vorzug).join()).not.toMatch(/gewonnen|verloren/)
  })

  it('nennt Rochade und Entwicklung', () => {
    const { fen, vorzug } = nach('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6')
    expect(aussicht(fen, 'd2d3 f8c5 c2c3 a7a6 e1g1 d7d6'.split(' '), 'w', vorzug)[0]).toBe('Dein König steht sicher')
  })
})

describe('Der beste Zug im Vergleich', () => {
  it('sagt, was der zweitbeste Zug kostet', () => {
    const b = besterZug('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 30', [matt(1, 'd1d8'), zeile(500, 'd1d7 g8f8')])!
    expect(b.zug.san).toBe('Rd8#')
    expect(b.vergleich).toBe('Mit Td7 hättest du kein Matt mehr.')
  })

  it('nennt einen gleich guten Zug auch so', () => {
    const { fen, vorzug } = nach('e2e4 e7e5')
    expect(besterZug(fen, [zeile(30, 'g1f3 b8c6 f1b5'), zeile(28, 'b1c3 g8f6 g1f3')], vorzug)?.vergleich).toMatch(/^Genauso gut ist Sc3: /)
  })

  it('sagt nicht „bleibt in der Mitte“, wenn die andere Variante später rochiert', () => {
    const fen = 'r3k2r/2q1bppp/p3p3/1pp1P3/8/2PR3P/PP2QPP1/R1B3K1 b kq - 2 17'
    const v = [zeile(5, 'e8g8 a2a4 c5c4 d3g3 g7g6 e2e4 a8d8 c1h6 f8e8 e4f4'), zeile(-42, 'a8d8 d3d8 e7d8 a2a4 e8g8 a4b5 a6b5 e2b5 c7e5 c1e3')]
    const text = besterZug(fen, v)!.vergleich!
    expect(text).toContain('Dein König kommt dann erst später in Sicherheit.')
    expect(besterZug(fen, [v[0], { ...v[1], pv: v[1].pv.slice(0, 4) }])!.vergleich).toContain('Dein König bleibt in der Mitte.')
  })

  it('nennt ein Ziel der Figur nur, wenn sie wirklich dorthin unterwegs ist', () => {
    // Der Turm kommt von a8. Nach a7 hätte er auch direkt gekonnt.
    const turm = besterZug('r2q1rk1/5pp1/1pn1pn1p/3p4/3P4/2PQ1N2/P2B1PPP/R4RK1 b - - 0 15', [zeile(110, 'a8a3 f1b1 f6e4 b1b3 a3a7 h2h4')])!
    expect(turm.wirkung).not.toContain('auf den Weg')
    const springer = besterZug('4k3/5ppp/8/8/8/8/5PPP/4KN2 w - - 0 30', [zeile(300, 'f1d2 e8d7 d2c4 d7e6')])!
    expect(springer.wirkung).toBe('Bringt den Springer auf den Weg nach c4.')
  })

  it('kommt ohne zweiten Zug aus', () => {
    const { fen } = nach('e2e4 e7e5')
    expect(besterZug(fen, [zeile(30, 'g1f3 b8c6')])?.vergleich).toBeNull()
  })
})

describe('Absicht des Gegners', () => {
  it('erkennt eine Mattdrohung', () => {
    const spiel = new Chess()
    for (const z of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5']) spiel.move(z)
    const fen = stellungFuerDrohung(spiel)!
    expect(absicht(fen, matt(1, 'h5f7'), zeile(30, 'g7g6 h5f3'))).toMatchObject({ von: 'h5', nach: 'f7', droht: true, text: 'Stockfish droht matt mit Dxf7#.' })
  })

  it('unterscheidet Drohung und Wunsch', () => {
    const { fen } = nach('e2e4 e7e5 g1f3')
    const f = stellungFuerDrohung(new Chess(fen))!
    expect(absicht(f, zeile(180, 'f3e5 d8e7 d2d4'), zeile(-30, 'b8c6 f1b5'))).toMatchObject({ droht: true, zug: { san: 'Nxe5' } })
    expect(absicht(f, zeile(60, 'd2d4 b8c6'), zeile(-30, 'b8c6 f1b5'))?.text).toMatch(/^Stockfish möchte d4 spielen\./)
  })

  it('fragt nicht, wenn man im Schach steht', () => {
    const { fen } = nach('e2e4 f7f6 d1h5')
    expect(stellungFuerDrohung(new Chess(fen))).toBeNull()
  })
})

describe('Der Bezug zum Plan', () => {
  it('nennt zuerst, was der Zug für das Ziel tut', () => {
    const fen = '1r1q1rk1/p1p2pp1/P3p2p/1p1nN3/3PQ3/1RP5/2P2PPP/R5K1 b - - 0 20'
    const v = [zeile(0, 'b8b6 e4d3 d5f4 d3e3 f4d5'), zeile(-5, 'd8c8 a1b1 a7a5')]
    const k = kurs(fen, v)!
    expect(k.ziel?.id).toBe('schwach:a6')
    expect(besterZug(fen, v, null, k)).toMatchObject({ dientZiel: true, weiter: null })
    expect(besterZug(fen, v, null, k)!.wirkung).toMatch(/^Greift den schwachen Bauern auf a6 an/)
  })

  it('sagt, womit der Plan weitergeht, wenn der Zug erst etwas anderes erledigt', () => {
    const fen = 'r1bqk2r/pp1n1ppp/3bpn2/3p4/3P4/2PB1N2/PP1N1PPP/R1BQK2R w KQkq - 0 9'
    const v = [zeile(40, 'd1e2 d8c7 e1g1 e8g8 f1e1'), zeile(35, 'e1g1 e8g8 f1e1')]
    const b = besterZug(fen, v, null, kurs(fen, v))!
    expect(b.dientZiel).toBe(false)
    expect(b.weiter).toBe('Dein Plan geht danach weiter: Kurze Rochade.')
  })

  it('sagt nichts doppelt', () => {
    const b = besterZug('r1bqkb1r/p3pp1p/2pp1np1/8/4P3/3B4/PPP2PPP/RNBQ1RK1 w kq - 0 9', [zeile(0, 'b2b3 f8g7 c1b2 e8g8')])!
    expect(b.wirkung).toBe('Macht dem Läufer das Feld b2 frei.')
  })

  it('öffnet nur einen Weg, der vorher versperrt war', () => {
    const b = besterZug('3r2k1/5p1p/6p1/1p2b1q1/2p1R3/2P2P1P/1P3PB1/1Q4K1 w - - 0 30', [zeile(-60, 'b1e1 e5f4 e4e8')])!
    expect(b.wirkung).not.toContain('öffnet')
    expect(b.wirkung).toContain('greift zusammen mit dem Turm auf e4 den Läufer auf e5 an')
  })

  it('nennt einen Springer im Zentrum nicht untätig', () => {
    const v = [zeile(34, 'e4c5 c7d6 c5b3 h8e8 a2a4 g7g6 h2h3 f6f5 e6c4 e8e1'), zeile(26, 'e6d7 c7b6 f2f4 b8c7 d7e6'), zeile(20, 'e4d2 h8e8 e6h3')]
    expect(kurs('1k1r3r/ppb3pp/2p1Bp1n/8/4N3/2P3P1/PPK2P1P/3RR3 w - - 1 23', v)?.ziel?.warum).not.toContain('untätig')
  })
})
