import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { alle, lese, loesche, speichere } from './db'

describe('IndexedDB-Speicher', () => {
  it('speichert, liest und löscht Partien', async () => {
    await speichere('partien', { id: 'p1', pgn: '1. e4 e5' })
    expect(await lese('partien', 'p1')).toEqual({ id: 'p1', pgn: '1. e4 e5' })
    expect((await alle<{ id: string }>('partien')).map((p) => p.id)).toContain('p1')
    await loesche('partien', 'p1')
    expect(await lese('partien', 'p1')).toBeUndefined()
  })

  it('vergibt fortlaufende Nummern für Aktivitäten', async () => {
    await speichere('aktivitaeten', { zeit: '2026-12-22T10:00:00Z', typ: 'taktik', thema: 'Gabel', richtig: true })
    await speichere('aktivitaeten', { zeit: '2026-12-22T10:05:00Z', typ: 'taktik', thema: 'Gabel', richtig: false })
    const liste = await alle<{ id: number }>('aktivitaeten')
    expect(liste.length).toBeGreaterThanOrEqual(2)
    expect(liste.every((a) => typeof a.id === 'number')).toBe(true)
  })
})
