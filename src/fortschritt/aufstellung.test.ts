import { describe, expect, it } from 'vitest'
import { LEKTIONEN, kennungVon } from '../lektionen/daten'
import { aufstellung, naechstesZiel, type Leistung } from './aufstellung'
import { bauernReihe, besteSerie, type Aktivitaet } from './statistik'

const am = (tag: string, mehr: Partial<Aktivitaet> = {}): Aktivitaet => ({ zeit: `${tag}T12:00:00`, typ: 'taktik', thema: 'fork', richtig: true, ...mehr })
const LEER: Leistung = { aktivitaeten: [], lektionen: [], eroeffnungen: [], sturmRekord: 0, partien: [] }
const ziel = (l: Partial<Leistung>, feld: string) => aufstellung({ ...LEER, ...l }).find((z) => z.feld === feld)!

describe('Beste Serie', () => {
  it('findet die längste Folge von Tagen, auch über den Monatswechsel', () => {
    expect(besteSerie([])).toBe(0)
    expect(besteSerie(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-01', '2026-12-04', '2026-12-05'].map((t) => am(t)))).toBe(3)
  })
  it('hängt nicht von der Reihenfolge ab', () => {
    expect(besteSerie(['2026-03-30', '2026-03-28', '2026-03-29'].map((t) => am(t)))).toBe(3)
  })
})

describe('Tagesbauer', () => {
  it('geht mit jeder Übung ein Feld weiter und bleibt auf der achten Reihe stehen', () => {
    expect([0, 1, 5, 6, 40].map(bauernReihe)).toEqual([2, 3, 7, 8, 8])
  })
})

describe('Aufstellung', () => {
  it('hat für jedes Feld der ersten beiden Reihen genau ein Ziel mit der richtigen Figur', () => {
    const ziele = aufstellung(LEER)
    expect(ziele.map((z) => z.feld).sort()).toEqual('abcdefgh'.split('').flatMap((l) => [`${l}1`, `${l}2`]).sort())
    for (const z of ziele) expect(z.art, z.feld).toBe(z.feld[1] === '2' ? 'p' : 'rnbqkbnr'['abcdefgh'.indexOf(z.feld[0])])
    expect(ziele.some((z) => z.erreicht)).toBe(false)
  })
  it('zählt nur Aufgaben, die allein gelöst sind', () => {
    const neun = Array.from({ length: 9 }, () => am('2026-12-01'))
    const ohne = [am('2026-12-01', { hilfe: true }), am('2026-12-01', { wiederholt: true }), am('2026-12-01', { richtig: false }), am('2026-12-01', { typ: 'strategie' })]
    expect(ziel({ aktivitaeten: [...neun, ...ohne] }, 'b2')).toMatchObject({ stand: 9, erreicht: false })
    expect(ziel({ aktivitaeten: [...neun, am('2026-12-02')] }, 'b2')).toMatchObject({ stand: 10, erreicht: true })
  })
  it('verlangt für eine Lektion alle ihre Aufgaben', () => {
    const [erste] = LEKTIONEN.filter((l) => l.aufgaben.length > 1)
    const alle = erste.aufgaben.map((_, i) => `${erste.id}:${i}`)
    expect(ziel({ lektionen: alle.slice(1) }, 'a2').erreicht).toBe(false)
    expect(ziel({ lektionen: alle }, 'a2').erreicht).toBe(true)
    expect(ziel({ lektionen: LEKTIONEN.flatMap((l) => l.aufgaben.map((_, i) => `${l.id}:${i}`)) }, 'e1').erreicht).toBe(true)
  })
  it('nimmt eine gelöste Lektion nicht zurück, wenn später eine Aufgabe dazukommt', () => {
    const mitNachtrag = LEKTIONEN.filter((l) => l.aufgaben.some((a) => a.nachtrag))
    expect(mitNachtrag.length).toBeGreaterThan(0)
    const ohne = LEKTIONEN.flatMap((l) => l.aufgaben.map((a, i) => (a.nachtrag ? '' : kennungVon(l, i))).filter(Boolean))
    expect(ziel({ lektionen: ohne }, 'e1').erreicht).toBe(true)
    // Alle anderen Aufgaben zählen weiter: Fehlt eine davon, fehlt das Ziel.
    expect(ziel({ lektionen: ohne.slice(1) }, 'e1').erreicht).toBe(false)
  })
  it('die Dame kommt erst mit einem Sieg gegen Stufe 5 oder höher', () => {
    const partien = (stufe: string, ergebnis: 'sieg' | 'niederlage') => ({ partien: [{ stufe, ergebnis }] })
    expect(ziel(partien('Mittel', 'sieg'), 'd1').erreicht).toBe(false)
    expect(ziel(partien('Mittel', 'sieg'), 'h1').erreicht).toBe(true)
    expect(ziel(partien('Eher schwer', 'niederlage'), 'd1').erreicht).toBe(false)
    expect(ziel(partien('Eher schwer', 'sieg'), 'd1').erreicht).toBe(true)
  })
  it('schlägt das Ziel vor, das am weitesten ist, und nichts mehr, wenn alles steht', () => {
    expect(naechstesZiel(aufstellung(LEER))?.feld).toBe('a2')
    expect(naechstesZiel(aufstellung({ ...LEER, sturmRekord: 8 }))?.feld).toBe('g2')
    expect(naechstesZiel(aufstellung(LEER).map((z) => ({ ...z, erreicht: true })))).toBeNull()
  })
})
