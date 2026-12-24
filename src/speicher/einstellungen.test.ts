import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { lese, speichere } from './db'
import { aendere, einstellung, ladeEinstellungen, setzeEinstellung } from './einstellungen'

describe('Einstellungen', () => {
  it('übernimmt die alte Aufgabenstufe als Startwertung', async () => {
    await speichere('einstellungen', { name: 'taktik', wert: { stufe: 'mittel', serie: 1, fehlerSerie: 0 } })
    await ladeEinstellungen()
    expect(einstellung('taktikWertung')).toEqual({ wertung: 1300, anzahl: 0 })
  })
  it('ergänzt fehlende Felder und behält gespeicherte Werte', async () => {
    await speichere('einstellungen', { name: 'ton', wert: { an: false } })
    await ladeEinstellungen()
    expect(einstellung('ton')).toEqual({ an: false, trotzStumm: false, klang: 'fein', signale: 'glas' })
  })
  it('nimmt den neuen Klang der Signale, auch wenn noch der frühere gespeichert ist', async () => {
    await speichere('einstellungen', { name: 'ton', wert: { an: true, klang: 'stark', signal: 'marimba' } })
    await ladeEinstellungen()
    expect(einstellung('ton')).toMatchObject({ klang: 'stark', signale: 'glas' })
  })
  it('speichert Änderungen dauerhaft', async () => {
    aendere('spiel', { stufe: 6 })
    setzeEinstellung('lektionen', ['1:0'])
    await new Promise((r) => setTimeout(r, 20))
    expect((await lese<{ wert: { stufe: number } }>('einstellungen', 'spiel'))?.wert.stufe).toBe(6)
    await ladeEinstellungen()
    expect(einstellung('lektionen')).toEqual(['1:0'])
  })
})
