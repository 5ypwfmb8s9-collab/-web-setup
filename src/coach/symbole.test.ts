import { describe, expect, it } from 'vitest'
import { BEWERTUNGEN } from './einstufung'
import { KATEGORIEN } from './kategorien'
import { ZUG_SYMBOLE } from './symbole'

describe('Zugsymbole', () => {
  it('hat für jede der elf Bewertungen ein Symbol mit Zeichen, Namen und Erklärung', () => {
    expect(BEWERTUNGEN).toHaveLength(11)
    for (const art of BEWERTUNGEN) {
      const s = ZUG_SYMBOLE[art]
      expect(s.titel).toBe(KATEGORIEN[art].name)
      expect(s.linie ?? s.flaeche).toBeTruthy()
      expect(s.farbe).toMatch(/^#[0-9a-f]{6}$/)
      expect(KATEGORIEN[art].bedeutung.length).toBeGreaterThan(20)
      expect(KATEGORIEN[art].wann.length).toBeGreaterThan(20)
    }
  })
})
