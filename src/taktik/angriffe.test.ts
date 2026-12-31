import { Chess, type Color, type Square } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { blickAufKoenig, drohung, drohungText, istRuhig } from './angriff'
import { aufgabenStellung, endetMatt, imFach, ladeAlles, ladeAngriffe, loeserFarbe, loesungszuege, naechsteAufgabe, type Raetsel } from './aufgaben'
import { THEMEN, istMattThema, type Thema } from './themen'
import { SIGNAL } from './ursache'

const angriffe = await ladeAngriffe()
const alle = await ladeAlles()
const loesungen = angriffe.map((r) => {
  const zuege = loesungszuege(r)
  const eigene = zuege.filter((_, i) => i % 2 === 1)
  /** Der wievielte eigene Zug das Matt vorbereitet. */
  const ruhig = eigene.findIndex((z) => istRuhig(z) && drohung(z.after, zuege.at(-1)) !== null)
  return { r, zuege, eigene, ruhig }
})
const offiziere = (fen: string) => fen.split(' ')[0].replace(/[^qrbnQRBN]/g, '').length
const blick = (fen: string, ich: Color) => Object.fromEntries(blickAufKoenig(fen, ich).map((b) => [b.art, b]))

describe('Matt vorbereiten (scripts/angriffe.mjs)', () => {
  it('jede Lösung ist legal, endet matt und braucht früh einen ruhigen Zug, der Matt droht', () => {
    expect(angriffe.length).toBeGreaterThan(300)
    for (const { r, zuege, eigene, ruhig } of loesungen) {
      expect(zuege.length, r.id).toBe(r.zuege.length)
      expect(zuege.at(-1)!.san.endsWith('#'), r.id).toBe(true)
      expect(eigene.length, r.id).toBeGreaterThanOrEqual(2)
      expect(eigene.length, r.id).toBeLessThanOrEqual(6)
      expect([0, 1], r.id).toContain(ruhig)
      expect(offiziere(zuege[0].after), `${r.id} ist kein Mittelspiel`).toBeGreaterThan(6)
      expect(endetMatt(r) && r.themen.every((t) => THEMEN[t]), r.id).toBe(true)
    }
  }, 60_000)

  it('keine Stellung gibt es doppelt, auch nicht in den anderen Aufgaben', () => {
    const stellung = (r: Raetsel) => aufgabenStellung(r).fen.split(' ').slice(0, 4).join(' ')
    const eigeneStellungen = new Set(angriffe.map(stellung))
    expect(eigeneStellungen.size).toBe(angriffe.length)
    expect(alle.filter((r) => !r.angriff && eigeneStellungen.has(stellung(r))).map((r) => r.id)).toEqual([])
    expect(new Set(alle.map((r) => r.id)).size).toBe(alle.length)
  }, 60_000)

  it('sie bleiben unter sich: ein Thema, sonst nirgends', () => {
    const andere = (Object.keys(THEMEN) as Thema[]).filter((t) => t !== 'angriff')
    expect(angriffe.filter((r) => !imFach(r, 'angriff') || r.tag || !r.eigen || andere.some((t) => imFach(r, t))).map((r) => r.id)).toEqual([])
    expect(alle.filter((r) => imFach(r, 'angriff')).length).toBe(angriffe.length)
    expect(istMattThema('angriff')).toBe(false)
    expect(SIGNAL.angriff).toMatch(/deckt/)
  })

  it('wer anfängt, bekommt zuerst die leichten', () => {
    const gesehen = new Set<string>()
    const folge = Array.from({ length: 20 }, () => {
      const r = naechsteAufgabe(angriffe, 'angriff', 800, gesehen)!
      gesehen.add(r.id)
      return r
    })
    const mitte = [...angriffe].sort((a, b) => a.wertung - b.wertung)[angriffe.length >> 1].wertung
    expect(folge.every((r) => r.wertung < mitte)).toBe(true)
  })
})

describe('Blick auf den König', () => {
  // Jede vierte Aufgabe, vor dem ersten eigenen Zug.
  const stellungen = loesungen.filter((_, i) => i % 4 === 0).map(({ r, zuege }) => ({ id: r.id, fen: zuege[0].after, ich: loeserFarbe(r) }))

  it('Fluchtfelder sind genau die Felder, auf die der König ziehen könnte', () => {
    for (const { id, fen, ich } of stellungen) {
      const spiel = new Chess(fen)
      spiel.setTurn(ich === 'w' ? 'b' : 'w')
      const koenig = spiel.findPiece({ type: 'k', color: spiel.turn() })[0]
      const legal = spiel.moves({ square: koenig, verbose: true }).filter((z) => !z.isKingsideCastle() && !z.isQueensideCastle()).map((z) => z.to)
      const { flucht } = blick(fen, ich)
      expect(flucht.anzahl, id).toBe(legal.length)
      if (legal.length > 0) expect([...flucht.felder].sort(), id).toEqual(legal.sort())
      else expect(flucht).toMatchObject({ felder: [koenig], text: 'Der König kann nirgends hin.' })
    }
  }, 60_000)

  it('Zielfelder liegen am König, nur er deckt sie, und eine eigene Figur zielt darauf', () => {
    for (const { id, fen, ich } of stellungen) {
      const spiel = new Chess(fen)
      const er: Color = ich === 'w' ? 'b' : 'w'
      const koenig = spiel.findPiece({ type: 'k', color: er })[0]
      const { ziel } = blick(fen, ich)
      // Ohne Zielfeld gäbe es an der Stellung nichts zu erkennen.
      expect(ziel.anzahl, id).toBeGreaterThan(0)
      expect(ziel.anzahl, id).toBe(ziel.felder.length)
      for (const f of ziel.felder) {
        expect(spiel.attackers(f, er), `${id} ${f}`).toEqual([koenig])
        expect(spiel.attackers(f, ich).length, `${id} ${f}`).toBeGreaterThan(0)
        expect(ziel.text, id).toContain(f)
      }
    }
  }, 60_000)

  it('Angreifer: Jeder Pfeil beginnt bei einer eigenen Figur, und die übrigen nennt der Satz', () => {
    for (const { id, fen, ich } of stellungen) {
      const spiel = new Chess(fen)
      const { angreifer } = blick(fen, ich)
      const alleFiguren = (['q', 'r', 'b', 'n'] as const).flatMap((type) => spiel.findPiece({ type, color: ich }))
      expect(angreifer.pfeile.map((p) => p.von), id).toEqual(angreifer.felder)
      for (const f of alleFiguren) expect(angreifer.text, `${id} ${f}`).toContain(f)
      const [dabei, fehlen = ''] = angreifer.text.split('Noch nicht dabei')
      expect(alleFiguren.filter((f) => angreifer.felder.includes(f) !== dabei.includes(f) || angreifer.felder.includes(f) === fehlen.includes(f)), id).toEqual([])
    }
  }, 60_000)

  it('spricht richtig über eine bekannte Stellung', () => {
    const fen = 'r3r1k1/2p2p1p/p1n1pBp1/1p1qP3/3P4/5P2/P2Q1P1P/R4RK1 w - - 3 22'
    const { ziel, flucht, angreifer } = blick(fen, 'w')
    expect(ziel).toMatchObject({ name: 'Zielfelder', felder: ['g7', 'h8'], text: 'Nur der König deckt g7 und h8. Dein Läufer zielt schon darauf.' })
    expect(flucht).toMatchObject({ name: 'Fluchtfeld', felder: ['f8'], text: 'Der König kann nur nach f8.' })
    expect(angreifer.text).toBe('Dame d2 und Läufer f6 zielen auf Felder am König. Noch nicht dabei: Turm a1 und Turm f1.')
  })
})

describe('Drohung', () => {
  const nach = (fen: string, zug: string) => {
    const spiel = new Chess(fen)
    return spiel.move(zug)
  }

  it('nennt das Matt, das ein ruhiger Zug droht', () => {
    const d = drohung(nach('r3r1k1/2p2p1p/p1n1pBp1/1p1qP3/3P4/5P2/P2Q1P1P/R4RK1 w - - 3 22', 'Qh6').after)!
    expect(d).toMatchObject({ in: 1, zug: { from: 'h6', to: 'g7' } })
    expect(drohungText(d)).toBe('Dg7 matt')
  })

  it('ohne Matt gibt es keine Drohung', () => {
    expect(drohung(nach('r3r1k1/2p2p1p/p1n1pBp1/1p1qP3/3P4/5P2/P2Q1P1P/R4RK1 w - - 3 22', 'a4').after)).toBeNull()
    expect(drohung(new Chess().fen())).toBeNull()
  })

  it('das gedrohte Matt ist in jeder Aufgabe wirklich eines, wenn der Gegner nichts tut', () => {
    for (const { r, zuege, eigene, ruhig } of loesungen) {
      const zug = eigene[ruhig]
      const d = drohung(zug.after, zuege.at(-1))!
      const spiel = new Chess(zug.after)
      spiel.setTurn(zug.color)
      const matt = spiel.move({ from: d.zug.from as Square, to: d.zug.to as Square, promotion: d.zug.promotion })
      expect(d.in === 1 ? matt.san.endsWith('#') : matt.san.endsWith('+'), `${r.id} ${drohungText(d)}`).toBe(true)
    }
  }, 60_000)
})
