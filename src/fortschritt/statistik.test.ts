import { describe, expect, it } from 'vitest'
import { naechsteUebung, naechsterSchritt, staerkenUndSchwaechen, tagesSerie, tagVon, themenStand, uebungenProTag, type Aktivitaet } from './statistik'

const heute = new Date(2026, 11, 22, 15, 0)
const am = (tage: number, stunde = 12): string => new Date(2026, 11, 22 - tage, stunde).toISOString()
const a = (zeit: string, thema = 'fork', richtig = true): Aktivitaet => ({ zeit, typ: 'taktik', thema, richtig })

describe('Tagesserie', () => {
  it('zählt aufeinanderfolgende Tage und verzeiht den noch leeren heutigen Tag', () => {
    expect(tagesSerie([a(am(0)), a(am(1)), a(am(2))], heute)).toBe(3)
    expect(tagesSerie([a(am(1)), a(am(2))], heute)).toBe(2)
    expect(tagesSerie([a(am(2)), a(am(3))], heute)).toBe(0)
    expect(tagesSerie([], heute)).toBe(0)
  })
  it('rechnet mit der Ortszeit: kurz nach Mitternacht ist ein neuer Tag', () => {
    expect(tagVon(new Date(2026, 11, 22, 0, 10))).toBe('2026-12-22')
    expect(tagVon(new Date(2026, 11, 22, 23, 50))).toBe('2026-12-22')
    expect(tagesSerie([a(am(0, 0)), a(am(1, 23))], heute)).toBe(2)
  })
  it('übersteht die Zeitumstellung', () => {
    const zeiten = Array.from({ length: 6 }, (_, i) => new Date(2026, 9, 27 - i, 12).toISOString())
    expect(tagesSerie(zeiten.map((z) => a(z)), new Date(2026, 9, 27, 18))).toBe(6)
  })
})

describe('Auswertung nach Thema', () => {
  const daten = [
    a(am(0), 'fork', true), a(am(0), 'fork', true), a(am(0), 'fork', true), a(am(0), 'fork', true),
    a(am(1), 'pin', false), a(am(1), 'pin', false), a(am(1), 'pin', true),
    a(am(1), 'skewer', false),
  ]
  it('sortiert die schwächsten Themen nach vorn und zählt jedes Motiv einer Aufgabe', () => {
    expect(themenStand(daten).map((t) => t.thema)).toEqual(['skewer', 'pin', 'fork'])
    const mehrere = themenStand([{ ...a(am(0)), themen: ['fork', 'mateIn2'] }])
    expect(mehrere.map((t) => t.thema).sort()).toEqual(['fork', 'mateIn2'])
  })
  it('lässt Lektionen und Sturm aus der Themenwertung heraus', () => {
    expect(themenStand([{ zeit: am(0), typ: 'lektion', thema: 'Regeln', richtig: true }])).toEqual([])
  })
  it('nennt Stärken und Schwächen erst ab drei Versuchen', () => {
    const { staerken, schwaechen } = staerkenUndSchwaechen(themenStand(daten))
    expect(staerken.map((s) => s.thema)).toEqual(['fork'])
    expect(schwaechen.map((s) => s.thema)).toEqual(['pin'])
  })
  it('schlägt das schwächste Thema vor, sonst ein neues', () => {
    expect(naechsteUebung(themenStand(daten), ['fork', 'pin', 'mateIn1'])).toMatchObject({ thema: 'pin', grund: 'schwach' })
    expect(naechsteUebung([], ['fork', 'pin'])).toEqual({ thema: 'fork', grund: 'neu' })
    expect(naechsteUebung(themenStand([a(am(0))]), ['fork'])).toEqual({ thema: 'mix', grund: 'mix' })
  })
  it('zählt Übungen je Tag, Sturm-Punkte einzeln', () => {
    const tage = uebungenProTag([a(am(0)), a(am(0)), { zeit: am(2), typ: 'sturm', thema: 'mix', richtig: true, punkte: 14 }], heute)
    expect(tage).toHaveLength(7)
    expect(tage.map((t) => t.anzahl)).toEqual([0, 0, 0, 0, 14, 0, 2])
  })
})

describe('Dein nächster Schritt', () => {
  const neu = { thema: 'mateIn1', grund: 'neu' as const }
  const schwach = { thema: 'pin', grund: 'schwach' as const, stand: { thema: 'pin', gesamt: 5, richtig: 1, quote: 0.2 } }
  it('beginnt für Neue mit Lektion 1', () => {
    expect(naechsterSchritt(0, neu, 1)).toEqual({ art: 'lektion', id: 1 })
  })
  it('stellt eigene Fehler vor alles andere und ein schwaches Thema vor die nächste Lektion', () => {
    expect(naechsterSchritt(2, schwach, 3)).toEqual({ art: 'fehler', anzahl: 2 })
    expect(naechsterSchritt(0, schwach, 3)).toEqual({ art: 'uebung', uebung: schwach })
  })
  it('schlägt nach der letzten Lektion ein neues Thema vor', () => {
    expect(naechsterSchritt(0, neu, null)).toEqual({ art: 'uebung', uebung: neu })
  })
})
