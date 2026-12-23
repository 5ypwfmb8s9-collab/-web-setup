import { describe, expect, it } from 'vitest'
import { TITEL } from './texte'
import { ZUG_SYMBOLE } from './symbole'

describe('Zugsymbole', () => {
  it('hat für jede Einstufung ein Symbol mit Zeichen und Namen', () => {
    for (const art of Object.keys(TITEL) as (keyof typeof TITEL)[]) {
      const s = ZUG_SYMBOLE[art]
      expect(s.titel.length).toBeGreaterThan(2)
      expect(s.linie ?? s.flaeche).toBeTruthy()
      expect(s.farbe).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})
