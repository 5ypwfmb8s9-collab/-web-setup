import { Chess, type Color, type Square } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { blickAufKoenig, drohung, istRuhig } from '../taktik/angriff'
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
  it('enthält genau 21 Lektionen mit fortlaufenden Nummern', () => {
    expect(LEKTIONEN).toHaveLength(21)
    expect(LEKTIONEN.map((l) => l.id)).toEqual(Array.from({ length: 21 }, (_, i) => i + 1))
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

describe('Lektionen: Das Bild auf dem Brett stimmt', () => {
  const bild = (id: number) => LEKTIONEN[id - 1].bild
  const andere = (c: Color): Color => (c === 'w' ? 'b' : 'w')

  it('jeder Pfeil beginnt bei einer Figur und zeigt einen Zug, einen Angriff oder eine Deckung', () => {
    for (const { id, bild: b } of LEKTIONEN) {
      const spiel = new Chess(b.fen)
      for (const p of b.pfeile ?? []) {
        const figur = spiel.get(p.von as Square)
        expect(figur, `${id}: ${p.von}`).toBeTruthy()
        const zug = spiel.moves({ verbose: true }).some((m) => m.from === p.von && m.to === p.nach)
        const angriff = spiel.attackers(p.nach as Square, figur!.color).includes(p.von as Square)
        // Violett zeigt auch den Weg, der erst später frei wird.
        expect(zug || angriff || p.farbe === 'weg', `${id}: ${p.von}${p.nach}`).toBe(true)
      }
    }
  })

  it('nennt die richtige Zahl der Felder', () => {
    const zahl = (id: number) => new Chess(bild(id).fen).moves({ square: bild(id).figur! }).length
    expect([3, 4, 5].map(zahl)).toEqual([8, 13, 27])
    expect(new Chess(bild(6).fen).moves({ square: 'e8', verbose: true }).map((m) => m.to).sort()).toEqual(['d7', 'e7', 'f7'])
    expect(new Chess(bild(5).fen.replace('Q', 'R')).moves({ square: 'd4' })).toHaveLength(14)
  })

  it('die Türme landen bei der Rochade auf den markierten Feldern', () => {
    const turm = (uci: string) => zugPruefen(bild(9).fen, uci).spiel.findPiece({ type: 'r', color: 'w' })
    expect(turm('e1g1')).toContain('f1')
    expect(turm('e1c1')).toContain('d1')
    expect(bild(9).felder).toEqual(['f1', 'd1'])
  })

  it('zeigt wirklich Matt, Patt, Fesselung und Abzugsschach', () => {
    expect(new Chess(bild(7).fen).isCheckmate()).toBe(true)
    expect(new Chess(bild(8).fen).isStalemate()).toBe(true)
    const patt = new Chess(bild(8).fen)
    for (const f of bild(8).felder!) expect(patt.isAttacked(f, 'w'), f).toBe(true)
    expect(new Chess(bild(15).fen).moves({ square: 'e7' })).toHaveLength(0)
    expect(zugPruefen(bild(16).fen, 'e4d3').spiel.inCheck()).toBe(true)
    expect(zugPruefen(bild(20).fen, 'd3h7').spiel.isCheckmate()).toBe(true)
  })

  it('Matt vorbereiten: Der ruhige Zug droht genau das Matt, von dem der Text spricht', () => {
    const { bild: b, aufgaben } = LEKTIONEN[20]
    const ruhig = [{ fen: b.fen, uci: 'd2h6', ziel: 'g7' }, ...[[0, 'h7'], [2, 'g7'], [3, 'g7']].map(([i, ziel]) => ({ fen: aufgaben[i as number].fen, uci: aufgaben[i as number].loesungen[0], ziel }))]
    for (const { fen, uci, ziel } of ruhig) {
      const { zug } = zugPruefen(fen, uci)
      expect(blickAufKoenig(fen, 'w')[0].felder, fen).toContain(ziel)
      expect(istRuhig(zug), uci).toBe(true)
      expect(drohung(zug.after), uci).toMatchObject({ in: 1, zug: { to: ziel, piece: 'q' } })
      // Kein anderer ruhiger Zug droht dasselbe, sonst wäre eine richtige Antwort falsch.
      const andere = new Chess(fen).moves({ verbose: true }).filter((z) => istRuhig(z) && drohung(z.after)?.in === 1)
      expect(andere.map((z) => z.from + z.to)).toEqual([uci])
    }
    // Der voreilige Zug der Dame kostet sie wirklich.
    for (const a of aufgaben) for (const f of a.falsch ?? []) expect(zugPruefen(a.fen, f.zug).spiel.moves({ verbose: true }).map((z) => z.captured)).toEqual(['q'])
  })

  it('Gabel, gedeckte und ungedeckte Figuren, Freibauer und Außenposten stimmen', () => {
    const gabel = new Chess(bild(14).fen)
    for (const f of ['g7', 'd8'] as Square[]) expect(gabel.attackers(f, 'w')).toEqual(['e6'])
    expect(gabel.attackers('e6', 'b')).toEqual([])
    const deckung = new Chess(bild(17).fen)
    expect(deckung.attackers('g4', 'b')).toEqual([])
    expect(deckung.attackers('c6', 'b')).toEqual(['b7'])
    for (const id of [18, 19]) {
      const spiel = new Chess(bild(id).fen)
      const bauern = spiel.findPiece({ type: 'p', color: andere('w') }).map((f) => f[0])
      expect(bauern.filter((linie) => (id === 18 ? 'cde' : 'ce').includes(linie))).toEqual([])
    }
  })
})
