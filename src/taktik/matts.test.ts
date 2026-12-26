import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { spieleUci } from '../game/notation'
import { aufgabenStellung, endetMatt, imFach, ladeMitMatts, naechsteAufgabe, type Raetsel } from './aufgaben'
import { mattAus } from './matt'
import { nurEchteMattbilder } from './mattbild'
import { THEMEN, istMattThema, type Thema } from './themen'

const alle = await ladeMitMatts()
const zusatz = alle.filter((r) => r.zusatz)
const matts = alle.filter((r) => imFach(r, 'matt'))
const mattbilder = (r: Raetsel) => r.themen.filter((t) => t.endsWith('Mate'))

describe('Zusätzliche Matts (scripts/matts.mjs)', () => {
  it('jede Lösung ist Zug für Zug legal und endet nach der genannten Zahl von Zügen matt', () => {
    for (const r of zusatz) {
      const spiel = new Chess(r.fen)
      expect(r.zuege.every((uci) => spieleUci(spiel, uci) !== null) && spiel.isCheckmate(), r.id).toBe(true)
      expect(r.themen.filter((t) => t.startsWith('mateIn')), r.id).toEqual([`mateIn${Math.min(r.zuege.length / 2, 5)}`])
      expect(r.themen.every((t) => THEMEN[t]), r.id).toBe(true)
    }
  }, 120_000)

  it('keine Aufgabe und keine Stellung gibt es doppelt', () => {
    expect(new Set(alle.map((r) => r.id)).size).toBe(alle.length)
    const stellung = (r: Raetsel) => aufgabenStellung(r).fen.split(' ').slice(0, 4).join(' ')
    const gesehen = new Set(matts.filter((r) => !r.zusatz).map(stellung))
    expect(zusatz.filter((r) => gesehen.size === gesehen.add(stellung(r)).size).map((r) => r.id)).toEqual([])
  }, 60_000)

  it('sie kommen nur in den Matt-Themen vor', () => {
    expect(zusatz.filter((r) => imFach(r, 'mix') || r.tag || r.eroeffnung || !r.themen.every((t) => imFach(r, t) === istMattThema(t))).map((r) => r.id)).toEqual([])
  })
})

describe('Matt gemischt', () => {
  it('enthält über 30.000 Matts: jede Länge und jedes Mattbild, viele davon leicht', () => {
    expect(matts.length).toBeGreaterThan(30_000)
    expect(matts.every(endetMatt)).toBe(true)
    for (const t of (Object.keys(THEMEN) as Thema[]).filter((x) => istMattThema(x) && x !== 'matt')) {
      const passend = alle.filter((r) => imFach(r, t))
      expect(passend.length, t).toBeGreaterThanOrEqual(150)
      expect(passend.every((r) => imFach(r, 'matt')), t).toBe(true)
    }
    expect(matts.filter((r) => r.wertung < 1200).length).toBeGreaterThan(10_000)
  })

  it.each([800, 1200, 1600])('mischt wirklich (Wertung %i): Matt in 1, 2 und 3 und viele Mattbilder in 40 Aufgaben', (wertung) => {
    const gesehen = new Set<string>()
    const folge = Array.from({ length: 40 }, () => {
      const r = naechsteAufgabe(alle, 'matt', wertung, gesehen)!
      gesehen.add(r.id)
      return r
    })
    expect([...new Set(folge.map((r) => r.zuege.length / 2))]).toEqual(expect.arrayContaining([1, 2, 3]))
    expect(new Set(folge.flatMap(mattbilder)).size).toBeGreaterThanOrEqual(6)
  })

  it('das genannte Mattbild ist am Ende wirklich zu sehen', () => {
    const probe = matts.filter((r) => mattbilder(r).length > 0).filter((_, i) => i % 8 === 0)
    expect(probe.length).toBeGreaterThan(1000)
    for (const r of probe) {
      const spiel = new Chess(r.fen)
      for (const uci of r.zuege) spieleUci(spiel, uci)
      expect(nurEchteMattbilder(r.themen, mattAus(spiel.fen())), r.id).toEqual(r.themen)
    }
  }, 60_000)
})
