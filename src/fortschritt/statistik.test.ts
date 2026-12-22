import { describe, expect, it } from 'vitest'
import { naechsteUebung, staerkenUndSchwaechen, tagesSerie, themenStand, type Aktivitaet } from './statistik'

const a = (zeit: string, thema = 'Gabel', richtig = true): Aktivitaet => ({ zeit, typ: 'taktik', thema, richtig })

describe('Tagesserie', () => {
  it('zählt aufeinanderfolgende Tage bis heute', () => {
    const liste = [a('2026-12-20T09:00:00Z'), a('2026-12-21T09:00:00Z'), a('2026-12-22T09:00:00Z')]
    expect(tagesSerie(liste, new Date('2026-12-22T12:00:00Z'))).toBe(3)
  })

  it('zählt bis gestern, wenn heute noch nichts passiert ist', () => {
    const liste = [a('2026-12-20T09:00:00Z'), a('2026-12-21T09:00:00Z')]
    expect(tagesSerie(liste, new Date('2026-12-22T12:00:00Z'))).toBe(2)
  })

  it('bricht die Serie an einer Lücke ab', () => {
    const liste = [a('2026-12-18T09:00:00Z'), a('2026-12-22T09:00:00Z')]
    expect(tagesSerie(liste, new Date('2026-12-22T12:00:00Z'))).toBe(1)
    expect(tagesSerie([], new Date('2026-12-22T12:00:00Z'))).toBe(0)
  })
})

describe('Themenstatistik', () => {
  const liste = [
    a('2026-12-22T09:00:00Z', 'Gabel', true),
    a('2026-12-22T09:01:00Z', 'Gabel', true),
    a('2026-12-22T09:02:00Z', 'Gabel', true),
    a('2026-12-22T09:03:00Z', 'Matt in 1', false),
    a('2026-12-22T09:04:00Z', 'Matt in 1', false),
  ]

  it('berechnet Quoten und sortiert die schwächsten Themen nach vorn', () => {
    const stand = themenStand(liste)
    expect(stand[0].thema).toBe('Matt in 1')
    expect(stand[0].quote).toBe(0)
    expect(stand[1].quote).toBe(1)
  })

  it('trennt Stärken und Schwächen ab zwei Versuchen', () => {
    const { staerken, schwaechen } = staerkenUndSchwaechen(themenStand(liste))
    expect(staerken.map((s) => s.thema)).toEqual(['Gabel'])
    expect(schwaechen.map((s) => s.thema)).toEqual(['Matt in 1'])
  })

  it('schlägt die schwächste Übung vor', () => {
    const vorschlag = naechsteUebung(themenStand(liste), ['Gabel', 'Matt in 1', 'Fesselung'])
    expect(vorschlag).toContain('Matt in 1')
  })

  it('schlägt ein neues Thema vor, wenn nichts schwach ist', () => {
    const vorschlag = naechsteUebung([], ['Gabel', 'Fesselung'])
    expect(vorschlag).toContain('Gabel')
  })
})
