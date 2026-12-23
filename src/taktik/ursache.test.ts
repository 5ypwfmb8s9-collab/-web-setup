import { Chess, type Move } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { spieleUci } from '../game/notation'
import roh from './aufgaben.json'
import eigene from './eigene.json'
import { THEMEN, motive, type Thema } from './themen'
import { SIGNAL, ursachen, zwischen } from './ursache'

/** Eine Aufgabe: Stellung vor dem Fehler des Gegners und alle Züge in UCI. */
function gruende(fen: string, zuege: string, themen = 'middlegame') {
  const spiel = new Chess(fen)
  const alle = zuege.split(' ').map((z) => spieleUci(spiel, z)!)
  return ursachen(alle[0], alle.slice(1), themen.split(' ') as Thema[])
}
const zu = (id: string) => {
  const r = (roh.aufgaben as unknown as [string, string, string, number, number, string][]).find((x) => x[0] === id)!
  return gruende(r[1], r[2], r[5]).map((u) => u.text)
}

describe('Warum war die Taktik möglich?', () => {
  it('Grundreihenmatt: Der König war eingesperrt, und der Turm hat die Reihe verlassen', () => {
    expect(zu('FN2Pm')).toEqual([
      'Der König auf h1 war hinter seinen eigenen Figuren auf g2 und h2 eingesperrt. Auf der Grundreihe konnte er nicht ausweichen.',
      'Vorher hat der Turm auf f1 das Feld d1 bewacht. Mit Txf7 hat der Gegner diese Aufgabe aufgegeben.',
    ])
  })

  it('Spieß: König und Dame standen auf einer Diagonale', () => {
    expect(zu('hDcP2')[0]).toBe('Der König und die Dame auf d1 standen auf einer Diagonale. Dort trifft eine einzige Figur beide.')
  })

  it('Fesselung: Der gefesselte Bauer durfte nicht schlagen', () => {
    expect(zu('mEiaI')[0]).toBe('Der Bauer auf g2 war an den König gefesselt. Deshalb konnte er auf f3 nicht schlagen.')
  })

  it('ein Opfer nennt die Figur auf dem Zielfeld nicht ungedeckt', () => {
    // Der Läufer schlägt den Bauern auf e2, den ein Springer deckt.
    expect(zu('6x1yT').join(' ')).not.toContain('gedeckt')
  })

  it('erstickt: Die eigenen Figuren nehmen dem König alle Felder', () => {
    expect(zu('ciCBk')).toEqual(['Der König auf h8 hatte schon vorher kein freies Feld mehr: Drei eigene Figuren stehen ihm im Weg.'])
  })

  it('findet zu fast jeder Aufgabe einen Grund, und jede Aussage stimmt mit der Stellung überein', () => {
    const NAMEN = { König: 'k', Dame: 'q', Turm: 'r', Läufer: 'b', Springer: 'n', Bauer: 'p', Bauern: 'p' } as const
    let mitGrund = 0
    type Zeile = [string, string, string, number, number, string]
    const auswahl = [
      ...(roh.aufgaben as unknown as Zeile[]).filter((_, i) => i % 14 === 0),
      ...(eigene.aufgaben as unknown as Zeile[]).filter((_, i) => i % 4 === 0),
    ]
    for (const [id, fen, uci, , , themen] of auswahl) {
      const spiel = new Chess(fen)
      const alle = uci.split(' ').map((z) => spieleUci(spiel, z)!) as Move[]
      const davor = new Chess(alle[0].before)
      const vor = new Chess(alle[0].after)
      const gegner = alle[0].color
      const liste = ursachen(alle[0], alle.slice(1), themen.split(' ') as Thema[])
      if (liste.length > 0) mitGrund++
      expect(liste.length).toBeLessThanOrEqual(2)
      for (const { text, felder } of liste) {
        const wo = `${id}: ${text}`
        expect(text, wo).toMatch(/^[A-ZÄÖÜ].*\.$/)
        expect(text, wo).not.toMatch(/undefined|null|NaN| {2}|\.\./)
        expect(felder.length, wo).toBeGreaterThan(0)
        for (const [, name, feld] of text.matchAll(/(König|Dame|Turm|Läufer|Springer|Bauern?) auf ([a-h][1-8])/g)) {
          const da = [vor, davor].some((s) => s.get(feld as 'a1')?.type === NAMEN[name as keyof typeof NAMEN])
          expect(da, wo).toBe(true)
        }
        const lose = /^(?:Der|Die) (?:Dame|Turm|Läufer|Springer) auf ([a-h][1-8]) stand ohne Deckung/.exec(text)
        if (lose) expect(vor.attackers(lose[1] as 'a1', gegner), wo).toEqual([])
        const wache = /^Vorher hat .* auf ([a-h][1-8]) das Feld ([a-h][1-8]) bewacht/.exec(text)
        if (wache) {
          expect(davor.attackers(wache[2] as 'a1', gegner), wo).toContain(wache[1])
          expect(vor.attackers(wache[2] as 'a1', gegner), wo).not.toContain(alle[0].to)
        }
      }
    }
    expect(mitGrund / auswahl.length).toBeGreaterThan(0.8)
  }, 120_000)
})

describe('Hilfen', () => {
  it('kennt die Felder zwischen zwei Feldern einer Bahn', () => {
    expect(zwischen('a1', 'a4')).toEqual(['a2', 'a3'])
    expect(zwischen('h8', 'e5')).toEqual(['g7', 'f6'])
    expect(zwischen('a1', 'b3')).toEqual([])
    expect(zwischen('a1', 'a2')).toEqual([])
  })
  it('nennt das aussagekräftigste Motiv und zu jedem eine Regel', () => {
    expect(motive(['mateIn1', 'opening', 'smotheredMate'])[0]).toBe('smotheredMate')
    expect(motive(['mateIn2', 'middlegame', 'sacrifice'])[0]).toBe('mateIn2')
    expect(motive(['middlegame'])[0]).toBe('middlegame')
    expect(motive(['endgame', 'rookEndgame'])[0]).toBe('rookEndgame')
    for (const t of Object.keys(THEMEN) as Thema[]) expect(SIGNAL[t], t).toMatch(/[.?]$/)
  })
})
