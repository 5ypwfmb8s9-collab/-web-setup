import { Chess } from 'chess.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { eroeffnungZu, ladeBuch } from './buch'
import { KURSE, schritte, zuegeDer } from './kurse'

beforeAll(ladeBuch)

describe('Eröffnungskurse', () => {
  it('jede Kennung gibt es nur einmal', () => {
    expect(new Set(KURSE.map((k) => k.id)).size).toBe(KURSE.length)
  })

  for (const k of KURSE) {
    k.linien.forEach((l, i) => {
      it(`${k.name}, ${l.titel}: legal, begründet und im Buch`, () => {
        const zuege = zuegeDer(k, i)
        for (const [, warum] of schritte(k, i)) expect(warum).toMatch(/\.$/)
        // Mindestens die ersten vier Halbzüge und dazu ein Name aus dem Buch.
        const imBuch = zuege.map((z) => eroeffnungZu(z.after))
        expect(imBuch.slice(0, 4).every((n) => n !== null)).toBe(true)
        expect(imBuch.filter(Boolean).length).toBeGreaterThan(0)
      })

      it(`${k.name}, ${l.titel}: Felder mit Bauer oder Figur im Text stimmen`, () => {
        const zuege = zuegeDer(k, i)
        schritte(k, i).forEach(([, warum], n) => {
          for (const [, name, feld] of warum.matchAll(/(Bauern?|Läufer|Springer|Dame|Turm) auf ([a-h][1-8])/g)) {
            const art = { B: 'p', L: 'b', S: 'n', D: 'q', T: 'r' }[name[0]]
            const da = [zuege[n].before, zuege[n].after].some((f) => new Chess(f).get(feld as 'e4')?.type === art)
            expect(da, `${zuege[n].san}: ${warum}`).toBe(true)
          }
        })
      })
    })
  }
})
