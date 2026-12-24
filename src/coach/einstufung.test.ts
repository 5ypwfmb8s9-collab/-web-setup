import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { findeUci, uciVon } from '../game/notation'
import { beurteile as beurteileRoh, istOpfer, sobaldFest, stufeNachVerlust, type Bewertung, type Eingabe, type Zugurteil } from './einstufung'
import { analyse } from './testhilfe'

function beurteile(e: Eingabe): Zugurteil {
  const u = beurteileRoh(e)
  if (!u) throw new Error('Kein Urteil')
  return u
}

function stellung(...zuege: string[]) {
  const s = new Chess()
  for (const z of zuege) s.move(z)
  return s
}

describe('Einstufung nach Gewinnchance', () => {
  it('teilt den Verlust wie chess.com ein', () => {
    expect([0, 2, 4, 8, 15, 30].map(stufeNachVerlust)).toEqual(['ausgezeichnet', 'ausgezeichnet', 'gut', 'ungenau', 'fehler', 'patzer'])
  })

  it('+11 auf +9 ist kein Patzer: Die Partie bleibt gewonnen', () => {
    const fen = '4k3/8/8/8/8/8/3QR3/4K3 w - - 0 1'
    const u = beurteile({ fenVorher: fen, uci: 'd2d5', vorher: analyse([1100, 'd2d6']), nachher: analyse([-900, 'e8f8']) })
    expect(u.verlust).toBeLessThan(2)
    expect(u.bewertung).toBe('ausgezeichnet')
  })

  it('derselbe Verlust bei Gleichstand ist ein Patzer', () => {
    const s = new Chess()
    const u = beurteile({ fenVorher: s.fen(), uci: 'g2g4', vorher: analyse([30, 'e2e4']), nachher: analyse([230, 'd7d5']) })
    expect(u.verlust).toBeGreaterThan(20)
    expect(u.bewertung).toBe('patzer')
  })

  it('nimmt beide Werte aus derselben Suche, wenn der Zug darin vorkommt', () => {
    const s = new Chess()
    const u = beurteile({ fenVorher: s.fen(), uci: 'd2d4', vorher: analyse([30, 'e2e4', 'e7e5'], [28, 'd2d4', 'd7d5']), nachher: analyse([60, 'd7d5']) })
    expect(u.bewertung).toBe('ausgezeichnet')
    expect(u.folge).toEqual(['d7d5'])
  })

  it('Matt ist immer der beste Zug', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
    const u = beurteile({ fenVorher: s.fen(), uci: 'h5f7', vorher: analyse(['#1', 'h5f7']), nachher: null })
    expect(u.bewertung).toBe('bester')
    expect(u.gewinnNachher).toBe(100)
  })

  it('Seekadettenmatt: Das Damenopfer ist brillant', () => {
    const s = stellung('e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6')
    const zug = findeUci(s, 'f3e5')!
    expect(istOpfer(s, zug)).toBe(true)
    const u = beurteile({ fenVorher: s.fen(), uci: 'f3e5', vorher: analyse([250, 'f3e5', 'd6e5', 'd1g4'], [60, 'h2h3']), nachher: analyse([-250, 'd6e5', 'd1g4']) })
    expect(u.bewertung).toBe('brillant')
  })

  it('ein Opfer, das verliert, ist nicht brillant', () => {
    const s = stellung('e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Be7')
    const u = beurteile({ fenVorher: s.fen(), uci: 'c4f7', vorher: analyse([20, 'g1f3']), nachher: analyse([280, 'e8f7']) })
    expect(u.bewertung).toBe('patzer')
  })

  it('Zurückschlagen und eine Figur retten sind nicht „großartig“', () => {
    const s = stellung('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6')
    const letzter = s.history({ verbose: true }).at(-1)!
    const u = beurteile({ fenVorher: s.fen(), uci: 'd7c6', vorher: analyse([20, 'd7c6'], [-280, 'g8f6']), nachher: null, vorzug: letzter })
    expect(u.bewertung).toBe('bester')
    const r = stellung('e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6')
    expect(beurteile({ fenVorher: r.fen(), uci: 'b5a4', vorher: analyse([30, 'b5a4'], [-250, 'e1g1']), nachher: null }).bewertung).toBe('bester')
  })

  it('der einzige gute Zug ist großartig, der einzige erlaubte erzwungen', () => {
    const s = stellung('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5', 'Nxf7', 'Kxf7')
    const u = beurteile({ fenVorher: s.fen(), uci: 'd1f3', vorher: analyse([80, 'd1f3', 'f7e6'], [-250, 'e1g1']), nachher: analyse([-80, 'f7e6']) })
    expect(u.bewertung).toBe('stark')
    const eng = new Chess('7k/8/8/8/8/8/5q2/7K w - - 0 1')
    const einziger = eng.moves({ verbose: true })
    if (einziger.length === 1) {
      expect(beurteile({ fenVorher: eng.fen(), uci: uciVon(einziger[0]), vorher: analyse([-900, uciVon(einziger[0])]), nachher: null }).bewertung).toBe('erzwungen')
    }
  })

  it('eine größere Figur zurückzudrohen ist kein Opfer', () => {
    // Der Turm auf b1 hängt, Weiß droht aber mit e5 die Dame: Das gleicht den Verlust sofort aus.
    const fen = '4k3/8/5q2/8/4P3/8/6n1/1R4K1 w - - 0 1'
    const s = new Chess(fen)
    expect(istOpfer(s, findeUci(s, 'e4e5')!)).toBe(false)
  })
})

describe('Ab wann ein Urteil feststeht', () => {
  /** Zwischenstände einer Suche: Tiefe und das Urteil, das sich daraus ergibt. */
  const verlauf = (...staende: [number, Bewertung | null][]) => {
    let jetzt: Bewertung | null = null
    const fest = sobaldFest(() => (jetzt ? ({ bewertung: jetzt } as Zugurteil) : null))
    return staende.map(([tiefe, bewertung]) => {
      jetzt = bewertung
      return fest({ bestzug: null, tiefe, varianten: [] })
    })
  }

  it('wenn es über drei Tiefen gleich bleibt, frühestens ab Tiefe 13', () => {
    expect(verlauf([9, 'gut'], [10, 'gut'], [11, 'gut'], [12, 'gut'], [13, 'gut'])).toEqual([false, false, false, false, true])
    expect(verlauf([11, 'patzer'], [12, 'gut'], [13, 'gut'], [14, 'gut'])).toEqual([false, false, false, true])
    expect(verlauf([11, 'gut'], [12, 'gut'], [13, 'ungenau'], [14, 'gut'], [15, 'ungenau'])).toEqual([false, false, false, false, false])
  })

  it('und nie, solange es keines gibt', () => {
    expect(verlauf([11, null], [12, null], [13, null], [14, null])).toEqual([false, false, false, false])
  })
})

describe('Besondere Bewertungen', () => {
  const s = stellung('e4', 'e5')
  const nachSf3 = { fenVorher: s.fen(), uci: 'g1f3', vorher: analyse([30, 'g1f3', 'b8c6'], [25, 'f1c4']), nachher: analyse([-30, 'b8c6']) }

  it('Theorie steht vor „bester Zug“, aber nicht vor einem Fehler', () => {
    expect(beurteile({ ...nachSf3, theorie: 'Königsspringer-Eröffnung' })).toMatchObject({ bewertung: 'theorie', theorie: 'Königsspringer-Eröffnung' })
    const schwach = beurteile({ fenVorher: s.fen(), uci: 'e1e2', vorher: analyse([30, 'g1f3']), nachher: analyse([170, 'g8f6']), theorie: 'Bongcloud' })
    expect(schwach.bewertung).toBe('fehler')
    expect(schwach.theorie).toBeUndefined()
    // Das Königsgambit kostet ein paar Punkte und bleibt trotzdem Theorie.
    expect(beurteile({ fenVorher: s.fen(), uci: 'f2f4', vorher: analyse([30, 'g1f3']), nachher: analyse([42, 'e5f4']), theorie: 'Königsgambit' }).bewertung).toBe('theorie')
  })

  it('verpasst: Der Gegner macht einen Fehler, und die Antwort nutzt ihn nicht', () => {
    // Vorher ausgeglichen, der Gegner stellt eine Figur ein, danach ist wieder alles ausgeglichen.
    const eingabe = { fenVorher: s.fen(), uci: 'a2a3', vorher: analyse([420, 'g1f3']), nachher: analyse([0, 'b8c6']) }
    expect(beurteile({ ...eingabe, gewinnDavor: 50 }).bewertung).toBe('verpasst')
    // Stand man schon vorher auf Gewinn, ist derselbe Zug ein Patzer.
    expect(beurteile({ ...eingabe, gewinnDavor: 82 }).bewertung).toBe('patzer')
  })

  it('verpasst: ein kurzes Matt übersehen, ohne danach schlechter zu stehen', () => {
    const m = stellung('e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6')
    const u = beurteile({ fenVorher: m.fen(), uci: 'd2d3', vorher: analyse(['#1', 'h5f7']), nachher: analyse([-120, 'f6h5']) })
    expect(u.bewertung).toBe('verpasst')
  })

  it('erzwungen: im Schach hält nur ein Zug die Stellung', () => {
    const fen = '3r2k1/8/8/8/8/8/4BPPP/3r2K1 w - - 0 1'
    expect(new Chess(fen).moves()).toEqual(['Bf1', 'Bxd1'])
    const u = beurteile({ fenVorher: fen, uci: 'e2f1', vorher: analyse([-40, 'e2f1'], ['#-1', 'e2d1']), nachher: analyse([40, 'd1e1']) })
    expect(u.bewertung).toBe('erzwungen')
  })

  it('ohne verlässliche Zahlen gibt es keine Bewertung', () => {
    const leer = { bestzug: '', tiefe: 0, varianten: [] }
    expect(beurteileRoh({ fenVorher: s.fen(), uci: 'g1f3', vorher: leer, nachher: analyse([-30, 'b8c6']) })).toBeNull()
    expect(beurteileRoh({ fenVorher: s.fen(), uci: 'g1f3', vorher: analyse([30, 'e2e4']), nachher: leer })).toBeNull()
  })
})
