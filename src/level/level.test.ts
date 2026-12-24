import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { spieleUci } from '../game/notation'
import { ausDaten, type Aufgabendaten } from '../taktik/aufgaben'
import datenbank from '../taktik/aufgaben.json'
import { ladeLevel } from './daten'
import { platzVon, REIHEN, SPALTEN } from './pfad'
import { aktuellesLevel, istOffen, mitSternen, sterneInWelt } from './stand'
import { ANZAHL, JE_WELT, planVon, WELTEN } from './welten'

const level = await ladeLevel()
const nummern = Array.from({ length: ANZAHL }, (_, i) => i + 1)
const mittel = (nr: number) => level[nr - 1].reduce((s, r) => s + r.wertung, 0) / level[nr - 1].length

describe('Aufgaben der Level', () => {
  it('stammen unverändert aus der Lichess-Datenbank, keine kommt doppelt vor', () => {
    const nach = new Map(ausDaten(datenbank as unknown as Aufgabendaten).map((r) => [r.id, r]))
    const alle = level.flat()
    expect(level).toHaveLength(ANZAHL)
    expect(new Set(alle.map((r) => r.id)).size).toBe(alle.length)
    for (const r of alle) expect(nach.get(r.id)).toMatchObject({ fen: r.fen, zuege: r.zuege, wertung: r.wertung, themen: r.themen })
  })

  it('sind von Anfang bis Ende erlaubt und enden mit einem eigenen Zug', () => {
    for (const r of level.flat()) {
      const spiel = new Chess(r.fen)
      for (const u of r.zuege) expect(spieleUci(spiel, u), `${r.id} ${u}`).not.toBeNull()
      expect(r.zuege.length % 2, r.id).toBe(0)
      if (r.themen.includes('mateIn1')) expect(spiel.isCheckmate(), r.id).toBe(true)
    }
  })

  it('passen zum Motiv, das die Karte nennt', () => {
    for (const nr of nummern) {
      const plan = planVon(nr)
      expect(level[nr - 1], `Level ${nr}`).toHaveLength(plan.themen.length)
      for (const r of level[nr - 1]) expect(r.themen.some((t) => plan.themen.includes(t)), `Level ${nr}, ${r.id}`).toBe(true)
      for (const t of plan.themen) expect(level[nr - 1].some((r) => r.themen.includes(t)), `Level ${nr}, ${t}`).toBe(true)
    }
  })

  it('gehen in gemischten Leveln und Prüfungen quer durch die Welten bis zur ersten zurück', () => {
    const welten = (nr: number) => planVon(nr).themen.map((t) => WELTEN.findIndex((w) => w.themen.includes(t)))
    expect(welten(10)).toEqual([0, 0, 0, 0, 0])
    expect(welten(100)).toEqual([9, 7, 5, 2, 0])
    expect(welten(95)).toEqual([9, 6, 3, 0])
    expect(welten(98)).toEqual([9, 7, 4, 1])
    for (const nr of nummern) if (planVon(nr).art !== 'motiv') expect(welten(nr)[0]).toBe(planVon(nr).welt)
  })

  it('werden von Level zu Level schwerer', () => {
    for (const nr of nummern) {
      expect(Math.abs(mittel(nr) - planVon(nr).wertung), `Level ${nr}`).toBeLessThan(80)
      if (planVon(nr).platz > 1) expect(mittel(nr), `Level ${nr}`).toBeGreaterThan(mittel(nr - 1))
    }
  })
})

describe('Der Weg', () => {
  it('geht immer auf ein Nachbarfeld der anderen Farbe und schließt an die nächste Welt an', () => {
    for (let welt = 0; welt < WELTEN.length; welt++) {
      const felder = Array.from({ length: JE_WELT }, (_, i) => platzVon(welt, i + 1))
      expect(new Set(felder.map((f) => `${f.spalte},${f.reihe}`)).size).toBe(JE_WELT)
      for (const [i, f] of felder.entries()) {
        expect(f.spalte >= 0 && f.spalte < SPALTEN && f.reihe >= 0 && f.reihe < REIHEN).toBe(true)
        if (i === 0) continue
        expect(Math.abs(f.spalte - felder[i - 1].spalte) + Math.abs(f.reihe - felder[i - 1].reihe)).toBe(1)
        expect(f.hell).toBe(!felder[i - 1].hell)
      }
      expect(felder[JE_WELT - 1]).toMatchObject({ spalte: platzVon(welt + 1, 1).spalte, reihe: REIHEN - 1 })
    }
  })

  it('zeigt auf den Wegweisern echte Schachbilder', () => {
    /** Der Ausschnitt liegt in der Ecke f8 bis h6, der weiße König steht weit weg. */
    const stellung = (name: string) => {
      const z = WELTEN.find((w) => w.name === name)!.bild.split('/').map((r) => `.....${r}`.replace(/\.+/g, (l) => String(l.length)))
      return new Chess(`${z.join('/')}/8/8/8/8/K7 b - - 0 1`)
    }
    for (const w of WELTEN) expect(w.bild, w.name).toMatch(/^[.pnbrqkPNBRQK]{3}(\/[.pnbrqkPNBRQK]{3}){2}$/)
    for (const matt of ['Mattwiese', 'Jagdrevier', 'Meistergipfel']) expect(stellung(matt).isCheckmate(), matt).toBe(true)
    // Das Opfer gibt Schach und kann geschlagen werden.
    const opfer = stellung('Opferberg')
    expect(opfer.isCheck()).toBe(true)
    expect(opfer.moves().some((z) => z.startsWith('Kxh7'))).toBe(true)
  })
})

describe('Freischalten', () => {
  it('öffnet immer das nächste Level, Prüfungen sind jederzeit offen', () => {
    expect(aktuellesLevel({})).toBe(1)
    expect([1, 2, 10, 11, 100, 0, 101, 1.5, NaN].map((nr) => istOffen(nr, {}))).toEqual([true, false, true, false, true, false, false, false, false])
    const stand = mitSternen({}, 10, 1)
    expect(aktuellesLevel(stand)).toBe(11)
    expect(nummern.slice(0, 12).map((nr) => istOffen(nr, stand))).toEqual([...Array(11).fill(true), false])
    expect(aktuellesLevel({ 100: 1 })).toBe(100)
  })

  it('behält das beste Ergebnis', () => {
    const stand = mitSternen(mitSternen(mitSternen({}, 1, 2), 1, 1), 2, 3)
    expect(stand).toEqual({ 1: 2, 2: 3 })
    expect([sterneInWelt(0, stand), sterneInWelt(1, stand)]).toEqual([5, 0])
  })
})
