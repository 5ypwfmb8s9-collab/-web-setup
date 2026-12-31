import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { drohung } from './angriff'
import { ladeAngriffe, loesungszuege } from './aufgaben'
import { angriffszuege } from './vorbereitung'

const alle = (await ladeAngriffe()).map((r) => ({ r, zuege: angriffszuege(loesungszuege(r).slice(1)) }))
const text = (id: string) => alle.find((x) => x.r.id === id)!.zuege.map((z) => z.text)

describe('Matt vorbereiten: welcher Zug die Drohung erzeugt', () => {
  it('markiert in jeder Lösung einen eigenen Zug, nach dem wirklich Matt droht', () => {
    for (const { r, zuege } of alle) {
      const marken = zuege.filter((z) => z.vorbereitung)
      expect(marken.length, r.id).toBeGreaterThan(0)
      for (const { zug } of marken) {
        expect(zug.san, r.id).not.toMatch(/[+#]/)
        expect(drohung(zug.after), `${r.id} ${zug.san}`).not.toBeNull()
      }
      // Ein Schach oder das Matt selbst ist nie die Vorbereitung.
      expect(zuege.at(-1)!).toMatchObject({ text: 'Matt.', vorbereitung: false })
    }
  })

  it('erklärt jeden Zug in höchstens zwölf Wörtern', () => {
    for (const { r, zuege } of alle) for (const z of zuege) {
      expect(z.text.split(/\s+/).length, `${r.id}: ${z.text}`).toBeLessThanOrEqual(12)
      expect(z.text, r.id).toMatch(/^[A-ZÄÖÜ].*\.$/)
    }
  })

  it('sagt vom König nur dann „zwingt“, wenn er keine andere Wahl hat', () => {
    let gezwungen = 0
    for (const { r, zuege } of alle) for (const { zug, text: t } of zuege) {
      const wohin = t.match(/(wingt|reibt) den König nach (..)\./)
      if (!wohin) continue
      const antworten = new Chess(zug.after).moves({ verbose: true })
      expect(antworten.some((z) => z.piece === 'k' && z.to === wohin[2]), `${r.id} ${t}`).toBe(true)
      expect(antworten.length === 1, `${r.id} ${t}`).toBe(wohin[1] === 'wingt')
      if (wohin[1] === 'wingt') gezwungen++
    }
    expect(gezwungen).toBeGreaterThan(20)
  })

  it('beginnt eine Lösung mit einem Schach, ist erst der ruhige Zug danach die Vorbereitung', () => {
    const { zuege } = alle.find((x) => x.r.id === 'zzbIx8Q9b35')!
    expect(zuege.map((z) => z.vorbereitung)).toEqual([false, true, false])
    expect(text('zzbIx8Q9b35')).toEqual(['Zwingt den König nach f8.', 'Droht Dxg7 matt.', 'Matt.'])
    // Der erste Zug räumt den Verteidiger weg.
    expect(text('zSqD5SbqS58')[0]).toBe('Schlägt die Dame, die h5 gedeckt hat.')
  })

  it('unterscheidet eine neue Drohung von einer, die weiter besteht', () => {
    expect(text('zvyefMMO527').slice(0, 3)).toEqual(['Droht Dxg7 matt.', 'Wehrt das Schach ab. Das Matt droht weiter.', 'Droht wieder Dg7 matt.'])
    expect(alle.filter((x) => x.zuege.findIndex((z) => z.vorbereitung) > 0).length).toBeGreaterThan(20)
    expect(angriffszuege([])).toEqual([])
  })
})
